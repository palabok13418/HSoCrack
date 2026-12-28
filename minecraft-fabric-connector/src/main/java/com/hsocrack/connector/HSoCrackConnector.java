package com.hsocrack.connector;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.event.lifecycle.v1.ServerLifecycleEvents;
import net.fabricmc.loader.api.FabricLoader;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.players.NameAndId;
import net.minecraft.server.players.UserWhiteList;
import net.minecraft.server.players.UserWhiteListEntry;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

public final class HSoCrackConnector implements ModInitializer {
    private static final String MOD_ID = "hsocrack_connector";
    private static final String DEFAULT_API_URL = "https://hsocrack.vercel.app/minecraft/agent/manifest";
    private static final Gson GSON = new GsonBuilder().setPrettyPrinting().create();
    private static final Pattern UUID_PATTERN = Pattern.compile(
            "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
    );

    private volatile ScheduledExecutorService scheduler;
    private volatile boolean stopping;

    @Override
    public void onInitialize() {
        ServerLifecycleEvents.SERVER_STARTED.register(this::onServerStarted);
        ServerLifecycleEvents.SERVER_STOPPING.register(server -> stopPolling());
    }

    private void onServerStarted(MinecraftServer server) {
        stopping = false;
        final Path configPath = FabricLoader.getInstance().getConfigDir().resolve("hsocrack-connector.json");
        final ConnectorConfig config;
        try {
            config = ConnectorConfig.loadOrCreate(configPath);
        } catch (Exception error) {
            System.err.println("[" + MOD_ID + "] Could not read connector config: " + safeMessage(error));
            return;
        }

        if (config.token.isBlank()) {
            System.out.println("[" + MOD_ID + "] Installed. Add the private MINECRAFT_AGENT_TOKEN to "
                    + configPath + " and restart the server to enable automatic whitelist sync.");
            return;
        }

        HttpClient http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NEVER)
                .build();
        ScheduledExecutorService executor = Executors.newSingleThreadScheduledExecutor(runnable -> {
            Thread thread = new Thread(runnable, "HSoCrack-Fabric-Connector");
            thread.setDaemon(true);
            return thread;
        });
        scheduler = executor;
        executor.scheduleWithFixedDelay(
                () -> pollManifest(server, config, http),
                0,
                config.pollIntervalSeconds,
                TimeUnit.SECONDS
        );
        System.out.println("[" + MOD_ID + "] Outbound HTTPS whitelist sync enabled; polling every "
                + config.pollIntervalSeconds + " seconds.");
    }

    private void pollManifest(MinecraftServer server, ConnectorConfig config, HttpClient http) {
        if (stopping || !server.isRunning()) return;
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(config.apiUrl))
                    .timeout(Duration.ofSeconds(20))
                    .header("Accept", "application/json")
                    .header("Authorization", "Bearer " + config.token)
                    .GET()
                    .build();
            HttpResponse<String> response = http.send(
                    request,
                    HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8)
            );
            if (response.statusCode() != 200) {
                throw new IOException("Manifest endpoint returned HTTP " + response.statusCode() + ".");
            }
            Map<UUID, String> players = parseManifest(response.body());
            if (stopping || !server.isRunning()) return;
            server.execute(() -> {
                if (!stopping && server.isRunning()) applyManifest(server, players);
            });
        } catch (Exception error) {
            System.err.println("[" + MOD_ID + "] Whitelist sync failed; existing entries were left unchanged: "
                    + safeMessage(error));
        }
    }

    private Map<UUID, String> parseManifest(String body) {
        if (body == null || body.length() > 256 * 1024) {
            throw new IllegalArgumentException("Manifest response is missing or too large.");
        }
        JsonObject root = JsonParser.parseString(body).getAsJsonObject();
        if (!root.has("ok") || !root.get("ok").getAsBoolean()
                || !root.has("version") || root.get("version").getAsInt() != 1) {
            throw new IllegalArgumentException("Manifest format is not supported.");
        }
        long generatedAtMs = root.get("generatedAtMs").getAsLong();
        long ageMs = System.currentTimeMillis() - generatedAtMs;
        if (ageMs < -60_000 || ageMs > 5 * 60_000) {
            throw new IllegalArgumentException("Manifest is stale or has an invalid timestamp.");
        }

        JsonArray entries = root.getAsJsonArray("players");
        if (entries == null || entries.size() > 250) {
            throw new IllegalArgumentException("Manifest player list is missing or exceeds the 250-player safety limit.");
        }
        Map<UUID, String> players = new LinkedHashMap<>();
        for (JsonElement element : entries) {
            if (!element.isJsonObject()) throw new IllegalArgumentException("Manifest contains an invalid player entry.");
            JsonObject entry = element.getAsJsonObject();
            String uuidText = entry.get("uuid").getAsString();
            String gamertag = normalizeGamertag(entry.get("gamertag").getAsString());
            if (!UUID_PATTERN.matcher(uuidText).matches() || gamertag.isEmpty()) {
                throw new IllegalArgumentException("Manifest contains an invalid UUID or gamertag.");
            }
            UUID uuid = UUID.fromString(uuidText);
            players.putIfAbsent(uuid, gamertag);
        }
        return players;
    }

    private void applyManifest(MinecraftServer server, Map<UUID, String> desiredPlayers) {
        Path statePath = FabricLoader.getInstance().getConfigDir().resolve("hsocrack-connector-state.json");
        final Map<UUID, String> managed;
        try {
            managed = loadManagedState(statePath);
        } catch (Exception error) {
            System.err.println("[" + MOD_ID + "] Managed-entry state is unreadable; refusing to change the whitelist: "
                    + safeMessage(error));
            return;
        }

        UserWhiteList whitelist = server.getPlayerList().getWhiteList();
        Map<UUID, String> nextManaged = new LinkedHashMap<>(managed);
        boolean hasEligibleWhitelistedPlayer = false;

        for (Map.Entry<UUID, String> entry : managed.entrySet()) {
            UUID uuid = entry.getKey();
            if (desiredPlayers.containsKey(uuid)) continue;
            try {
                whitelist.remove(new NameAndId(uuid, entry.getValue()));
                nextManaged.remove(uuid);
                System.out.println("[" + MOD_ID + "] Removed HSoCrack-managed Bedrock whitelist entry: "
                        + entry.getValue() + ".");
            } catch (Exception error) {
                System.err.println("[" + MOD_ID + "] Could not remove managed entry " + uuid + ": "
                        + safeMessage(error));
                return;
            }
        }

        for (Map.Entry<UUID, String> entry : desiredPlayers.entrySet()) {
            UUID uuid = entry.getKey();
            String gamertag = entry.getValue();
            NameAndId identity = new NameAndId(uuid, gamertag);
            try {
                if (whitelist.isWhiteListed(identity)) {
                    hasEligibleWhitelistedPlayer = true;
                    if (nextManaged.containsKey(uuid)) nextManaged.put(uuid, gamertag);
                    continue;
                }
                boolean added = whitelist.add(new UserWhiteListEntry(identity));
                if (added) {
                    nextManaged.put(uuid, gamertag);
                    hasEligibleWhitelistedPlayer = true;
                    System.out.println("[" + MOD_ID + "] Added verified Bedrock player to whitelist: "
                            + gamertag + ".");
                } else if (whitelist.isWhiteListed(identity)) {
                    // Another administrator or mod added this entry concurrently.
                    hasEligibleWhitelistedPlayer = true;
                } else {
                    System.err.println("[" + MOD_ID + "] Minecraft did not accept whitelist entry for "
                            + gamertag + ".");
                }
            } catch (Exception error) {
                System.err.println("[" + MOD_ID + "] Could not add " + gamertag + ": " + safeMessage(error));
            }
        }

        if (hasEligibleWhitelistedPlayer && !server.getPlayerList().isUsingWhitelist()) {
            try {
                server.getCommands().performPrefixedCommand(
                        server.createCommandSourceStack(),
                        "whitelist on"
                );
                System.out.println("[" + MOD_ID + "] Enabled the vanilla whitelist after verifying a Bedrock player.");
            } catch (Exception error) {
                System.err.println("[" + MOD_ID + "] Could not enable the vanilla whitelist: " + safeMessage(error));
                return;
            }
        }

        try {
            saveManagedState(statePath, nextManaged);
        } catch (Exception error) {
            System.err.println("[" + MOD_ID + "] Could not save managed-entry state: " + safeMessage(error));
        }
    }

    private Map<UUID, String> loadManagedState(Path statePath) throws IOException {
        if (!Files.exists(statePath)) return new LinkedHashMap<>();
        String body = Files.readString(statePath, StandardCharsets.UTF_8);
        if (body.length() > 128 * 1024) throw new IOException("State file exceeds the size limit.");
        JsonObject root = JsonParser.parseString(body).getAsJsonObject();
        if (!root.has("version") || root.get("version").getAsInt() != 1) {
            throw new IOException("Unsupported managed-entry state version.");
        }
        JsonObject entries = root.getAsJsonObject("managedPlayers");
        if (entries == null) throw new IOException("Managed-entry state is missing.");
        Map<UUID, String> managed = new LinkedHashMap<>();
        for (Map.Entry<String, JsonElement> entry : entries.entrySet()) {
            if (!UUID_PATTERN.matcher(entry.getKey()).matches() || !entry.getValue().isJsonPrimitive()) {
                throw new IOException("Managed-entry state contains an invalid record.");
            }
            String gamertag = normalizeGamertag(entry.getValue().getAsString());
            if (gamertag.isEmpty()) throw new IOException("Managed-entry state contains an invalid gamertag.");
            managed.put(UUID.fromString(entry.getKey()), gamertag);
        }
        return managed;
    }

    private void saveManagedState(Path statePath, Map<UUID, String> managed) throws IOException {
        JsonObject root = new JsonObject();
        root.addProperty("version", 1);
        JsonObject entries = new JsonObject();
        for (Map.Entry<UUID, String> entry : managed.entrySet()) {
            entries.addProperty(entry.getKey().toString(), entry.getValue());
        }
        root.add("managedPlayers", entries);

        Files.createDirectories(statePath.getParent());
        Path temporary = statePath.resolveSibling(statePath.getFileName() + ".tmp");
        Files.writeString(temporary, GSON.toJson(root), StandardCharsets.UTF_8);
        try {
            Files.move(temporary, statePath, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException error) {
            Files.move(temporary, statePath, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private String normalizeGamertag(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        if (trimmed.isEmpty() || trimmed.codePointCount(0, trimmed.length()) > 16) return "";
        if (trimmed.codePoints().anyMatch(Character::isISOControl)) return "";
        if (trimmed.codePoints().noneMatch(Character::isLetterOrDigit)) return "";
        return trimmed;
    }

    private String safeMessage(Throwable error) {
        String message = error.getMessage();
        if (message == null || message.isBlank()) return error.getClass().getSimpleName();
        String safe = message.replaceAll("[\\\\r\\\\n\\\\t]+", " ");
        return safe.substring(0, Math.min(180, safe.length()));
    }

    private void stopPolling() {
        stopping = true;
        ScheduledExecutorService active = scheduler;
        scheduler = null;
        if (active != null) active.shutdownNow();
    }

    private record ConnectorConfig(String apiUrl, String token, int pollIntervalSeconds) {
        private static ConnectorConfig loadOrCreate(Path configPath) throws IOException {
            if (!Files.exists(configPath)) {
                JsonObject defaults = new JsonObject();
                defaults.addProperty("apiUrl", DEFAULT_API_URL);
                defaults.addProperty("token", "");
                defaults.addProperty("pollIntervalSeconds", 60);
                Files.createDirectories(configPath.getParent());
                Files.writeString(configPath, GSON.toJson(defaults), StandardCharsets.UTF_8);
                System.out.println("[" + MOD_ID + "] Created " + configPath + ".");
            }

            String body = Files.readString(configPath, StandardCharsets.UTF_8);
            if (body.length() > 16 * 1024) throw new IOException("Connector config exceeds the size limit.");
            JsonObject json = JsonParser.parseString(body).getAsJsonObject();
            String apiUrl = json.has("apiUrl") ? json.get("apiUrl").getAsString() : DEFAULT_API_URL;
            String token = json.has("token") ? json.get("token").getAsString().trim() : "";
            int interval = json.has("pollIntervalSeconds") ? json.get("pollIntervalSeconds").getAsInt() : 60;
            URI uri = URI.create(apiUrl);
            if (!"https".equalsIgnoreCase(uri.getScheme())
                    || !"hsocrack.vercel.app".equalsIgnoreCase(uri.getHost())
                    || !"/minecraft/agent/manifest".equals(uri.getPath())
                    || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null) {
                throw new IOException("apiUrl must be the official HSoCrack HTTPS manifest endpoint.");
            }
            if (interval < 30 || interval > 3600) throw new IOException("pollIntervalSeconds must be from 30 to 3600.");
            if (!token.isEmpty() && (token.length() < 40 || token.length() > 256)) {
                throw new IOException("token must be blank or between 40 and 256 characters.");
            }
            return new ConnectorConfig(apiUrl, token, interval);
        }
    }
}

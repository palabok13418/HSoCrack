# Stockton dashboard greetings and background palettes

## Greetings

The dashboard greeting inventory lives in `src/web/dashboard-greetings.js`.

There are 200 individually authored weather-aware lines: ten for each combination of four local-time periods (morning, afternoon, evening, late) and five greeting weather groups (clear, cloudy, rain, snow, storm). They are independent sentences rather than fill-in-the-blank templates. Each line is 6–8 words before the member's first name is appended, so the visible greeting stays within the 5–10 word target.

A separate set of 40 neutral, time-aware lines is used only when the current weather lookup is unavailable. The member's first name is appended once at the end. Weather details, temperature, headlines and local news are not inserted into the greeting text.

## Shared Stockton palette generator

The generator lives in `assets/web/heatwave-palette.js`. It returns five ordered color swatches and effect settings. Heatwave and all ReactBits backgrounds use the same generated swatches; each effect only maps those five colors to the parameters it exposes.

### Time-of-day model

The generator uses Stockton's coordinates (37.9577, -121.2908), the `America/Los_Angeles` timezone and the date's Pacific Standard/Daylight Time offset. It estimates equation of time, solar declination, sunrise, solar noon and sunset, so phase boundaries move through the year instead of treating sunset as the same clock time in winter and summer.

It generates reference palettes for eight phases:
- Night
- Pre-dawn
- Dawn
- Morning
- Midday
- Afternoon
- Golden hour
- Blue hour

### Weather model

The signed-in dashboard already receives cached current conditions from Open-Meteo through `/api/dashboard/greeting`. The weather response now also includes cloud cover, precipitation, rain, showers, snowfall and daylight state, in addition to temperature, humidity and wind.

The palette generator classifies current conditions as clear, cloudy, fog, rain, snow or storm. It adjusts hue, saturation, brightness and atmospheric tint using the weather code and the available cloud cover, temperature, humidity, wind and precipitation values. This gives the same time phase a different palette when the actual sky changes.

If the weather request is unavailable, the time-of-day reference palette remains usable without inventing weather. When a fresh weather response arrives, the dashboard broadcasts it to Heatwave and the ReactBits background manager. Both regenerate from the same function.

## Runtime behavior

- Solar phase and weather changes are checked every 15 seconds by the background renderers.
- The server caches the Open-Meteo current-weather request for ten minutes.
- Heatwave interpolates between generated appearances; ReactBits receive the same five swatches on each update.
- The weather event is shared across the active dashboard session; no weather API key or additional client-side weather provider is needed.

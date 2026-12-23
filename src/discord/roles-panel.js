import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';

async function withKeyLock(lockMap, key, work) {
  const previous = lockMap.get(key) || Promise.resolve();
  let release;
  const current = new Promise((resolve) => { release = resolve; });
  lockMap.set(key, current);
  await previous.catch(() => {});
  try {
    return await work();
  } finally {
    release();
    if (lockMap.get(key) === current) lockMap.delete(key);
  }
}

export const PRONOUN_OPTIONS = ['he', 'him', 'she', 'her', 'they', 'them', 'Elation', 'Nothing'];
const PRONOUN_LOOKUP = new Map(PRONOUN_OPTIONS.map((option) => [option.toLowerCase(), option]));

export function parsePronounInput(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new Error('Enter at least one pronoun.');
  const pieces = raw.split(/[,/]/).map((part) => part.trim());
  if (pieces.some((part) => !part)) {
    throw new Error('Separate each pronoun with a comma or slash and do not leave an empty entry.');
  }

  const selectedKeys = new Set();
  for (const piece of pieces) {
    const option = PRONOUN_LOOKUP.get(piece.toLowerCase());
    if (!option) {
      throw new Error('Available choices: he, him, she, her, they, them, Elation, or Nothing.');
    }
    const key = option.toLowerCase();
    if (selectedKeys.has(key)) throw new Error('Do not enter the same pronoun more than once.');
    selectedKeys.add(key);
  }

  const selected = PRONOUN_OPTIONS.filter((option) => selectedKeys.has(option.toLowerCase()));
  if (selected.includes('Nothing') && selected.length > 1) {
    throw new Error('Nothing must be selected by itself.');
  }
  return selected;
}

export function buildPronounRoleName(selected) {
  const selectedKeys = new Set(selected.map((option) => String(option).toLowerCase()));
  return PRONOUN_OPTIONS
    .filter((option) => selectedKeys.has(option.toLowerCase()))
    .join('/');
}

export function isPronounRoleName(roleName) {
  const raw = String(roleName ?? '');
  if (!raw) return false;
  const pieces = raw.split('/');
  if (pieces.some((piece) => !piece)) return false;
  const keys = new Set();
  for (const piece of pieces) {
    const option = PRONOUN_LOOKUP.get(piece.toLowerCase());
    if (!option || keys.has(option.toLowerCase())) return false;
    keys.add(option.toLowerCase());
  }
  if (keys.has('nothing') && keys.size > 1) return false;
  return buildPronounRoleName([...keys]) === raw;
}

export const TEXT_COLOR_OPTIONS = [
  { name: 'Red', value: 'red', color: 0xe53935, emoji: '🟥' },
  { name: 'Orange', value: 'orange', color: 0xfb8c00, emoji: '🟧' },
  { name: 'Yellow', value: 'yellow', color: 0xfdd835, emoji: '🟨' },
  { name: 'Green', value: 'green', color: 0x43a047, emoji: '🟩' },
  { name: 'Blue', value: 'blue', color: 0x1e88e5, emoji: '🟦' },
  { name: 'Indigo', value: 'indigo', color: 0x3949ab, emoji: '🟪' },
  { name: 'Violet', value: 'violet', color: 0x8e24aa, emoji: '🟣' },
];

export function parsePronounInput(input) {
  const raw = String(input ?? '').trim();
  if (!raw) throw new Error('Enter at least one pronoun.');
  const pieces = raw.split(',').map((part) => part.trim());
  if (pieces.length > 4) throw new Error('Choose up to four options, separated by commas (example: he/him, they/them).');
  if (pieces.some((part) => !part)) throw new Error('Separate each option with a comma and do not leave an empty entry.');
  const lookup = new Map(PRONOUN_OPTIONS.map((option) => [option.toLowerCase(), option]));
  const selected = pieces.map((piece) => {
    const match = lookup.get(piece.toLowerCase());
    if (!match) throw new Error('Available choices: he/him, she/her, they/them, Elation, or Nothing.');
    return match;
  });
  if (new Set(selected.map((value) => value.toLowerCase())).size !== selected.length) {
    throw new Error('Do not enter the same pronoun more than once.');
  }
  if (selected.includes('Nothing') && selected.length > 1) {
    throw new Error('Use Nothing by itself, or choose up to four other pronoun options.');
  }
  return selected;
}

export class RolesPanelService {
  constructor({ client, config }) {
    this.client = client;
    this.config = config;
    this.roleIds = null;
    this.colorChangeLocks = new Map();
    this.pronounChangeLocks = new Map();
    this.pronounRoleLocks = new Map();
  }

  async getGuild() {
    return this.client.guilds.fetch(this.config.guildId());
  }

  async ensureRoles(guild) {
    if (this.roleIds?.guildId === guild.id) return this.roleIds;
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      throw new Error('Give the bot the Manage Roles permission so it can create and assign the self-service roles.');
    }
    await guild.roles.fetch();

    const colors = new Map();
    for (const choice of TEXT_COLOR_OPTIONS) {
      const roleName = choice.name;
      let role = guild.roles.cache.find((candidate) => candidate.name === roleName);
      if (!role) {
        role = await guild.roles.create({
          name: roleName, color: choice.color, mentionable: false, hoist: false,
          reason: 'HSoCrack self-service text-color roles',
        });
      } else if (role.color !== choice.color) {
        await role.setColor(choice.color, 'Keep the HSoCrack rainbow color roles consistent.');
      }
      await role.setPosition(Math.max(1, me.roles.highest.position - 1));
      if (role.comparePositionTo(me.roles.highest) >= 0) {
        throw new Error('Move the bot highest role above the HSoCrack self-service roles.');
      }
      colors.set(choice.value, role);
    }
    this.roleIds = { guildId: guild.id, colors };
    return this.roleIds;
  }

  buildPanelPayload() {
    const embed = new EmbedBuilder().setColor(0xfd3f57).setTitle('HSoCrack Roles')
      .setFooter({ text: 'You can change your choices at any time.' });
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('hso:roles:pronouns').setLabel('Pronouns').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('hso:roles:color').setLabel('Color').setStyle(ButtonStyle.Secondary),
    );
    return { embeds: [embed], components: [row] };
  }

  async publish() {
    const guild = await this.getGuild();
    await this.ensureRoles(guild);
    const channel = await this.client.channels.fetch(this.config.rolesChannelId);
    if (!channel?.isTextBased?.() || typeof channel.send !== 'function' || channel.guild?.id !== guild.id) {
      throw new Error('The configured roles channel is unavailable or is not a text channel in the configured server.');
    }
    const recent = await channel.messages.fetch({ limit: 50 }).catch(() => null);
    const existing = recent?.find((message) => message.author?.id === this.client.user?.id &&
      message.embeds?.some((embed) => embed.title === 'HSoCrack Roles'));
    const payload = this.buildPanelPayload();
    const message = existing ? await existing.edit(payload) : await channel.send(payload);
    console.info('[roles] Self-service roles panel ' + (existing ? 'updated' : 'posted') +
      ' in channel ' + this.config.rolesChannelId + '.');
    return message;
  }

  buildPronounModal(userId) {
    const input = new TextInputBuilder().setCustomId('pronouns')
      .setLabel('Your pronouns').setPlaceholder('he, him, they')
      .setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(48);
    return new ModalBuilder().setCustomId('hso:roles:pronouns-modal:' + userId)
      .setTitle('Choose your pronouns')
      .addComponents(new ActionRowBuilder().addComponents(input));
  }

  async getOrCreatePronounRole(guild, selected) {
    const roleName = buildPronounRoleName(selected);
    const lockKey = guild.id + ':' + roleName.toLowerCase();
    return withKeyLock(this.pronounRoleLocks, lockKey, async () => {
      await guild.roles.fetch();
      const me = await guild.members.fetchMe();
      if (!me.permissions.has(PermissionFlagsBits.ManageRoles)) {
        throw new Error('Give the bot the Manage Roles permission so it can create and assign pronoun roles.');
      }

      let role = guild.roles.cache.find((candidate) => candidate.name === roleName);
      if (!role) {
        role = await guild.roles.create({
          name: roleName,
          color: 0x8a8a8a,
          mentionable: false,
          hoist: false,
          reason: 'HSoCrack self-service pronoun combination: ' + roleName,
        });
      }
      await role.setPosition(Math.max(1, me.roles.highest.position - 1));
      if (role.comparePositionTo(me.roles.highest) >= 0) {
        throw new Error('Move the bot highest role above the HSoCrack self-service roles.');
      }
      return role;
    });
  }

  async applyPronouns(interaction) {
    const selected = parsePronounInput(interaction.fields.getTextInputValue('pronouns'));
    const guild = await this.getGuild();
    await this.ensureRoles(guild);

    return withKeyLock(
      this.pronounChangeLocks,
      guild.id + ':' + interaction.user.id,
      async () => {
        const role = await this.getOrCreatePronounRole(guild, selected);
        const member = await guild.members.fetch(interaction.user.id);
        const removeIds = member.roles.cache
          .filter((memberRole) => isPronounRoleName(memberRole.name) || memberRole.name.startsWith('Pronoun · '))
          .map((memberRole) => memberRole.id);
        if (removeIds.length) {
          await member.roles.remove(removeIds, 'Member updated pronoun roles through HSoCrack.');
        }
        await member.roles.add(role.id, 'Member selected a combined pronoun role through HSoCrack.');
        return selected;
      },
    );
  }

  async applyTextColor(interaction, value) {
    if (value !== 'default' && !TEXT_COLOR_OPTIONS.some((choice) => choice.value === value)) {
      throw new Error('That color is not available.');
    }

    // Serialize changes per member so two fast picker submissions cannot leave
    // multiple color roles assigned at the same time.
    const lockKey = String(interaction.guildId || this.config.guildId()) + ':' + interaction.user.id;
    const previous = this.colorChangeLocks.get(lockKey) || Promise.resolve();
    let release;
    const lock = new Promise((resolve) => { release = resolve; });
    this.colorChangeLocks.set(lockKey, lock);
    await previous.catch(() => {});

    try {
      const guild = await this.getGuild();
      const roles = await this.ensureRoles(guild);
      const member = await guild.members.fetch(interaction.user.id);
      const roleIds = [...roles.colors.values()].map((role) => role.id);
      const removeIds = member.roles.cache
        .filter((role) => roleIds.includes(role.id) || role.name.startsWith('Text Color · '))
        .map((role) => role.id);

      if (removeIds.length) {
        await member.roles.remove(removeIds, 'Member changed their HSoCrack color.');
      }

      if (value !== 'default') {
        const selectedRole = roles.colors.get(value);
        if (!selectedRole) throw new Error('That color is not available.');
        await member.roles.add(selectedRole.id, 'Member selected a HSoCrack rainbow text color.');
      }
      return value;
    } finally {
      release();
      if (this.colorChangeLocks.get(lockKey) === lock) {
        this.colorChangeLocks.delete(lockKey);
      }
    }
  }

  async handleInteraction(interaction) {
    if (interaction.guildId !== this.config.guildId()) return false;
    if (interaction.isButton?.() && interaction.customId === 'hso:roles:pronouns') {
      await interaction.showModal(this.buildPronounModal(interaction.user.id));
      return true;
    }
    if (interaction.isButton?.() && interaction.customId === 'hso:roles:color') {
      const menu = new StringSelectMenuBuilder().setCustomId('hso:roles:color-choice:' + interaction.user.id)
        .setPlaceholder('Choose your name color').setMinValues(1).setMaxValues(1)
        .addOptions(
          ...TEXT_COLOR_OPTIONS.map((choice) => ({
            label: choice.name, value: choice.value, emoji: choice.emoji,
            description: 'Set your name to ' + choice.name.toLowerCase(),
          })),
          { label: 'Default', value: 'default', emoji: '⬜', description: 'Use the server normal name color' },
        );
      await interaction.reply({
        content: 'Choose one color from red through violet.',
        components: [new ActionRowBuilder().addComponents(menu)],
        ephemeral: true,
      });
      return true;
    }
    if (interaction.isModalSubmit?.() && interaction.customId.startsWith('hso:roles:pronouns-modal:')) {
      const ownerId = interaction.customId.split(':').at(-1);
      if (ownerId !== interaction.user.id) {
        await interaction.reply({ content: 'This pronoun form belongs to another member.', ephemeral: true });
        return true;
      }
      await interaction.deferReply({ ephemeral: true });
      try {
        const selected = await this.applyPronouns(interaction);
        await interaction.editReply('Your pronoun role is now: **' + buildPronounRoleName(selected) + '**.');
      } catch (error) {
        await interaction.editReply('⚠️ ' + String(error?.message || error).slice(0, 1200));
      }
      return true;
    }
    if (interaction.isStringSelectMenu?.() && interaction.customId.startsWith('hso:roles:color-choice:')) {
      const ownerId = interaction.customId.split(':').at(-1);
      if (ownerId !== interaction.user.id) {
        await interaction.reply({ content: 'This color picker belongs to another member.', ephemeral: true });
        return true;
      }
      await interaction.deferReply({ ephemeral: true });
      try {
        const value = interaction.values[0];
        await this.applyTextColor(interaction, value);
        const label = value === 'default' ? 'the server default' :
          TEXT_COLOR_OPTIONS.find((choice) => choice.value === value)?.name;
        await interaction.editReply('Your name color is now **' + label + '**.');
      } catch (error) {
        await interaction.editReply('⚠️ ' + String(error?.message || error).slice(0, 1200));
      }
      return true;
    }
    return false;
  }
}

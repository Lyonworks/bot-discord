require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  Events,
  ActivityType,
} = require('discord.js');
const {
  joinVoiceChannel,
  getVoiceConnection,
  VoiceConnectionStatus,
  entersState,
} = require('@discordjs/voice');
const ROLES = require('./config/roles');

const TOKEN = process.env.BOT_TOKEN;
const GUILD_ID = process.env.GUILD_ID;
const VOICE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID;
const JOIN_LOG_CHANNEL_ID = process.env.JOIN_LOG_CHANNEL_ID;
const LEAVE_LOG_CHANNEL_ID = process.env.LEAVE_LOG_CHANNEL_ID;
const ROLE_CHANNEL_ID = process.env.ROLE_CHANNEL_ID;

if (!TOKEN || !GUILD_ID || !VOICE_CHANNEL_ID) {
  console.error('Pastikan BOT_TOKEN, GUILD_ID, dan VOICE_CHANNEL_ID sudah diisi di file .env');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
  ],
});

// ==================== VOICE AFK ====================

function connectToVoice() {
  const guild = client.guilds.cache.get(GUILD_ID);
  if (!guild) {
    console.error('Guild tidak ditemukan. Cek GUILD_ID.');
    return;
  }

  const channel = guild.channels.cache.get(VOICE_CHANNEL_ID);
  if (!channel) {
    console.error('Voice channel tidak ditemukan. Cek VOICE_CHANNEL_ID.');
    return;
  }

  console.log(`Mencoba join ke voice channel: ${channel.name}`);

  const connection = joinVoiceChannel({
    channelId: VOICE_CHANNEL_ID,
    guildId: GUILD_ID,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true,
    selfMute: false,
  });

  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    console.log('Terputus dari voice, mencoba reconnect...');
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch (err) {
      console.log('Reconnect otomatis gagal, join ulang manual...');
      connection.destroy();
      setTimeout(connectToVoice, 5_000);
    }
  });

  connection.on(VoiceConnectionStatus.Destroyed, () => {
    console.log('Koneksi voice hancur, join ulang dalam 5 detik...');
    setTimeout(connectToVoice, 5_000);
  });

  connection.on('error', (err) => {
    console.error('Voice connection error:', err);
  });

  console.log('Bot berhasil join dan standby di voice channel.');
}

// ==================== ROLE PICKER PANEL ====================

function buildRolePickerComponents() {
  const rows = [];
  let currentRow = new ActionRowBuilder();

  ROLES.forEach((role, index) => {
    if (index > 0 && index % 5 === 0) {
      rows.push(currentRow);
      currentRow = new ActionRowBuilder();
    }
    const button = new ButtonBuilder()
      .setCustomId(`rolepick_${role.roleId}`)
      .setLabel(role.label)
      .setStyle(ButtonStyle.Primary);
    if (role.emoji) button.setEmoji(role.emoji);
    currentRow.addComponents(button);
  });

  if (currentRow.components.length > 0) rows.push(currentRow);
  return rows;
}

async function setupRolePickerPanel() {
  if (!ROLE_CHANNEL_ID) return;

  const channel = await client.channels.fetch(ROLE_CHANNEL_ID).catch(() => null);
  if (!channel) {
    console.error('ROLE_CHANNEL_ID tidak ditemukan.');
    return;
  }

  const buttonRows = buildRolePickerComponents();

  const container = new ContainerBuilder()
    .setAccentColor(0x5865f2)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent('## GODBOYS')
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent('TEKAN BUTTON DI BAWAH INI UNTUK MENGAMBIL ROLE')
    );

  buttonRows.forEach((row) => container.addActionRowComponents(row));

  const messages = await channel.messages.fetch({ limit: 20 }).catch(() => null);
  const existing = messages?.find((m) => m.author.id === client.user.id);

  if (existing) {
    await existing.edit({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    }).catch(() => {});
    console.log('Panel role picker diperbarui.');
  } else {
    await channel.send({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    });
    console.log('Panel role picker dikirim ke channel.');
  }
}

// ==================== LOG JOIN / LEAVE MEMBER ====================

async function getJoinLogChannel() {
  if (!JOIN_LOG_CHANNEL_ID) return null;
  return client.channels.fetch(JOIN_LOG_CHANNEL_ID).catch(() => null);
}

async function getLeaveLogChannel() {
  if (!LEAVE_LOG_CHANNEL_ID) return null;
  return client.channels.fetch(LEAVE_LOG_CHANNEL_ID).catch(() => null);
}

client.on(Events.GuildMemberAdd, async (member) => {
  updateBotStatus();
  const logChannel = await getJoinLogChannel();
  const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / 86_400_000);

  const embed = new EmbedBuilder()
    .setTitle('Member Baru Masuk')
    .setColor(0x00FF00)
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: 'User', value: `${member.user.tag} (<@${member.id}>)`, inline: false },
      { name: 'User ID', value: member.id, inline: true },
      { name: 'Akun Dibuat', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
      { name: 'Umur Akun', value: `${accountAgeDays} hari`, inline: true },
      { name: 'Jumlah Member Sekarang', value: `${member.guild.memberCount}`, inline: true }
    )
    .setTimestamp();

  if (accountAgeDays < 7) {
    embed.addFields({ name: 'Peringatan', value: 'Akun ini baru dibuat kurang dari 7 hari.' });
  }

  const verifyRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setLabel('Verify')
      .setStyle(ButtonStyle.Link)
      .setURL(`https://discord.com/channels/${GUILD_ID}/${ROLE_CHANNEL_ID}`)
  );

  if (logChannel) {
    await logChannel.send({ embeds: [embed], components: [verifyRow] })
      .catch((err) => console.error('Gagal kirim log join:', err));
  }
});

client.on(Events.GuildMemberRemove, async (member) => {
  updateBotStatus();
  const logChannel = await getLeaveLogChannel();
  if (!logChannel) return;

  const joinedTimestamp = member.joinedTimestamp;
  const roles = member.roles?.cache
    ? member.roles.cache.filter((r) => r.id !== member.guild.id).map((r) => r.name).join(', ') || '-'
    : '-';

  const embed = new EmbedBuilder()
    .setTitle('Member Keluar')
    .setColor(0xFF0000)
    .setThumbnail(member.user.displayAvatarURL())
    .addFields(
      { name: 'User', value: `${member.user.tag}`, inline: false },
      { name: 'User ID', value: member.id, inline: true },
      {
        name: 'Bergabung Sejak',
        value: joinedTimestamp ? `<t:${Math.floor(joinedTimestamp / 1000)}:R>` : 'Tidak diketahui',
        inline: true,
      },
      { name: 'Role Terakhir', value: roles, inline: false },
      { name: 'Jumlah Member Sekarang', value: `${member.guild.memberCount}`, inline: true }
    )
    .setTimestamp();

  await logChannel.send({ embeds: [embed] }).catch((err) => console.error('Gagal kirim log leave:', err));
});

// ==================== INTERAKSI TOMBOL ROLE PICKER ====================

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isButton()) return;
  if (!interaction.customId.startsWith('rolepick_')) return;

  const roleId = interaction.customId.replace('rolepick_', '');
  const member = interaction.member;

  try {
    const role = await interaction.guild.roles.fetch(roleId);
    if (!role) {
      await interaction.reply({ content: 'Role tidak ditemukan, hubungi admin.', ephemeral: true });
      return;
    }

    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(roleId);
      await interaction.reply({ content: `Role **${role.name}** dilepas.`, ephemeral: true });
    } else {
      await member.roles.add(roleId);
      await interaction.reply({ content: `Role **${role.name}** ditambahkan.`, ephemeral: true });
    }
  } catch (err) {
    console.error('Gagal proses role picker:', err);
    await interaction.reply({
      content: 'Gagal mengubah role. Pastikan role bot berada di atas role yang dipilih.',
      ephemeral: true,
    });
  }
});

// ==================== READY & RECONNECT VOICE ====================

client.once(Events.ClientReady, async () => {
  console.log(`Login sebagai ${client.user.tag}`);
  connectToVoice();
  await setupRolePickerPanel();
});

client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  if (oldState.member.id === client.user.id) {
    const wasConnected = oldState.channelId === VOICE_CHANNEL_ID;
    const isConnected = newState.channelId === VOICE_CHANNEL_ID;
    if (wasConnected && !isConnected) {
      console.log('Bot keluar dari voice channel target, mencoba join lagi...');
      const existing = getVoiceConnection(GUILD_ID);
      if (existing) existing.destroy();
      setTimeout(connectToVoice, 3_000);
    }
  }
});

client.login(TOKEN);

// ==================== STATUS BOT (ONLINE & MEMBER) ====================

const nf = new Intl.NumberFormat('id-ID');

async function updateBotStatus() {
  try {
    const guild = await client.guilds.fetch({
      guild: GUILD_ID,
      withCounts: true,
      force: true,
    });

    const total = guild.approximateMemberCount ?? guild.memberCount;
    const online = guild.approximatePresenceCount ?? 0;

    client.user.setPresence({
      activities: [
        {
          name: `${nf.format(online)} online | ${nf.format(total)} member`,
          type: ActivityType.Watching,
        },
      ],
      status: 'online',
    });
  } catch (err) {
    console.error('Gagal update status bot:', err);
  }
}

client.once(Events.ClientReady, async () => {
  console.log(`Login sebagai ${client.user.tag}`);
  connectToVoice();
  await setupRolePickerPanel();

  await updateBotStatus();
  setInterval(updateBotStatus, 60_000);
});

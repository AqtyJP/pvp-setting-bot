import "dotenv/config";
import fs from "fs";
import {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  PermissionFlagsBits
} from "discord.js";

/* ===============================
   ENV
================================ */
const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const LOG_CHANNEL = process.env.LOG_CHANNEL;

/* ===============================
   JSON
================================ */
const DATA_FILE = "./tournaments.json";
let tournaments = fs.existsSync(DATA_FILE)
  ? JSON.parse(fs.readFileSync(DATA_FILE, "utf8"))
  : {};

const saveTournaments = () =>
  fs.writeFileSync(DATA_FILE, JSON.stringify(tournaments, null, 2));

/* ===============================
   Client
================================ */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Channel]
});

/* ===============================
   Commands
================================ */
const commands = [
  new SlashCommandBuilder()
    .setName("tournament")
    .setDescription("大会管理")
    .addSubcommand(s =>
      s.setName("entry")
        .setDescription("大会にエントリー")
        .addStringOption(o => o.setName("name").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("cancel")
        .setDescription("エントリーをキャンセル")
        .addStringOption(o => o.setName("name").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("list")
        .setDescription("大会一覧を見る")
    )
    .addSubcommand(s =>
      s.setName("create")
        .setDescription("大会を作成（管理者）")
        .addStringOption(o => o.setName("name").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("delete")
        .setDescription("大会を削除（管理者）")
        .addStringOption(o => o.setName("name").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("time")
        .setDescription("大会開始日時を設定（管理者）")
        .addStringOption(o => o.setName("name").setDescription("大会名").setRequired(true))
        .addStringOption(o => o.setName("date").setDescription("YYYY-MM-DD").setRequired(true))
        .addStringOption(o => o.setName("time").setDescription("HH:MM").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("userban")
        .setDescription("ユーザーを大会BAN（管理者）")
        .addUserOption(o => o.setName("user").setDescription("対象").setRequired(true))
        .addStringOption(o => o.setName("tournament").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("ban_lifted")
        .setDescription("大会BANを解除（管理者）")
        .addUserOption(o => o.setName("user").setDescription("対象").setRequired(true))
        .addStringOption(o => o.setName("tournament").setDescription("大会名").setRequired(true))
    )
    .addSubcommand(s =>
      s.setName("people")
       .setDescription("参加者一覧を見る")
       .addStringOption(o =>
       o.setName("name")
        .setDescription("大会名")
        .setRequired(true)
    )
)
    .addSubcommand(s =>
  s.setName("limit")
    .setDescription("大会の参加上限人数を設定")
    .addIntegerOption(o =>
      o.setName("count")
        .setDescription("参加上限人数")
        .setRequired(true)
        .setMinValue(1)
    )
)
.addSubcommand(s =>
  s.setName("start")
    .setDescription("大会を開始する")
    .addStringOption(o =>
      o.setName("name")
        .setDescription("大会名")
        .setRequired(true)
    )
)

].map(c => c.toJSON());

const rest = new REST({ version: "10" }).setToken(TOKEN);
await rest.put(
  Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
  { body: commands }
);

/* ===============================
   Ready
================================ */
client.once("ready", () => {
  console.log(`${client.user.tag} 起動完了`);
});

/* ===============================
   Interaction（★1つだけ）
================================ */
client.on("interactionCreate", async i => {
  if (!i.isChatInputCommand()) return;
  if (i.commandName !== "tournament") return;

  const sub = i.options.getSubcommand();
  const name = i.options.getString("name");
  const log = client.channels.cache.get(LOG_CHANNEL);

  /* ---------- LIST ---------- */
  if (sub === "list") {
    const embed = new EmbedBuilder()
      .setColor("#00c8ff")
      .setTitle("# 🏆 現在の大会一覧");

    if (!Object.keys(tournaments).length) {
      embed.setDescription("📭 現在開催中の大会はありません。");
    } else {
      embed.setDescription(
        Object.keys(tournaments).map(n => `• **${n}**`).join("\n")
      );
    }

    return i.reply({ embeds: [embed], ephemeral: true });
  }

  /* ---------- PEOPLE CHECK ---------- */
if (sub === "people") {
  const t = tournaments[name];
  if (!t) {
    return i.reply({
      content: "❌ その大会は存在しません。",
      ephemeral: true
    });
  }

  const entries = t.entries ?? [];
  const penalties = t.penalties ?? {};

  if (!entries.length) {
    return i.reply({
      content: "📭 まだ参加者がいません。",
      ephemeral: true
    });
  }

  const lines = [];

  for (const uid of entries) {
    let user;
    try {
      user = await client.users.fetch(uid);
    } catch {
      continue;
    }

    if (penalties[uid]) {
      lines.push(`🔴 **${user.tag}** ｜ BAN`);
    } else {
      lines.push(`🟢 **${user.tag}**`);
    }
  }

  const embed = new EmbedBuilder()
    .setColor("#7CFC00") // 黄緑
    .setTitle(`# 👥 ${name} 参加者一覧`)
    .setDescription(lines.join("\n"));

  return i.reply({
    embeds: [embed],
    ephemeral: true
  });
}

  /* ---------- ENTRY ---------- */
  if (sub === "entry") {
    const t = tournaments[name];
    if (!t)
      return i.reply({ content: "❌ その大会は存在しません。", ephemeral: true });

    const p = t.penalties?.[i.user.id] ?? 0;
    if (p >= 4)
      return i.reply({ content: "✖ 永久出場停止です。", ephemeral: true });
    if (p > 0)
      return i.reply({ content: "✖ 現在出場できません。", ephemeral: true });

    if (t.entries.includes(i.user.id))
      return i.reply({ content: "⚠️ 既にエントリー済みです。", ephemeral: true });

    t.entries.push(i.user.id);
    saveTournaments();

    const dm = new EmbedBuilder()
      .setColor("#00c8ff")
      .setTitle(`# 「${name}」にエントリーしました！`)
      .setDescription(`## 大会まであと **${t.daysLeft}日** です！`);

    i.user.send({ embeds: [dm] }).catch(() => {});
    await i.reply({ content: "📩 DMを確認してください！", ephemeral: true });
    log?.send(`🟦 ${i.user.tag} が ${name} にエントリー`);
  }

  /* ---------- CANCEL ---------- */
  if (sub === "cancel") {
    const t = tournaments[name];
    if (!t)
      return i.reply({ content: "❌ その大会は存在しません。", ephemeral: true });

    t.entries = t.entries.filter(id => id !== i.user.id);
    saveTournaments();

    const dm = new EmbedBuilder()
      .setColor("#ff4d4d")
      .setTitle(`# 「${name}」のエントリーをキャンセルしました`)
      .setDescription("## またのご参加をお待ちしています");

    i.user.send({ embeds: [dm] }).catch(() => {});
    return i.reply({ content: "📩 DMを確認してください！", ephemeral: true });
  }

  /* ---------- LIMIT ---------- */
if (sub === "limit") {
  const t = tournaments[name];
  const limit = i.options.getInteger("count");

  if (!t) {
    return i.reply({ content: "❌ 大会が存在しません。", ephemeral: true });
  }

  if (t.started) {
    return i.reply({ content: "❌ すでに開始された大会です。", ephemeral: true });
  }

  t.limit = limit;
  saveTournaments();

  return i.reply({
    content: `✅ **${name}** の参加上限を **${limit}人** に設定しました。`,
    ephemeral: true
  });
}

/* ---------- START ---------- */
if (sub === "start") {
  const t = tournaments[name];

  if (!t) {
    return i.reply({ content: "❌ その大会は存在しません。", ephemeral: true });
  }

  if (t.started) {
    return i.reply({ content: "⚠️ すでに大会は開始されています。", ephemeral: true });
  }

  if (t.limit && t.entries.length < t.limit) {
    return i.reply({
      content: `❌ 参加人数が足りません（${t.entries.length}/${t.limit}）`,
      ephemeral: true
    });
  }

  t.started = true;
  saveTournaments();

  return i.reply({
    content: `🏁 **${name}** を開始しました！`,
    allowedMentions: { parse: [] }
  });
}

  /* ---------- 管理者 ---------- */
  if (!i.memberPermissions.has(PermissionFlagsBits.ManageGuild))
    return i.reply({ content: "❌ 権限がありません。", ephemeral: true });

  if (sub === "create") {
    tournaments[name] = {
      createdAt: Date.now(),
      startAt: null,
      daysLeft: 7,
      entries: [],
      penalties: {},
      closed: false
    };
    saveTournaments();
    return i.reply(`🟢 大会 **${name}** を作成しました`);
  }

  if (sub === "delete") {
    delete tournaments[name];
    saveTournaments();
    return i.reply(`🗑️ 大会 **${name}** を削除しました`);
  }

  if (sub === "time") {
    const t = tournaments[name];
    if (!t)
      return i.reply({ content: "❌ 大会なし", ephemeral: true });

    const d = i.options.getString("date");
    const tm = i.options.getString("time");
    t.startAt = new Date(`${d}T${tm}:00`).getTime();
    t.daysLeft = Math.ceil((t.startAt - Date.now()) / 86400000);
    saveTournaments();

    return i.reply(`⏰ **${name}** の開始日時を設定しました`);
  }

  if (sub === "userban") {
    const user = i.options.getUser("user");
    const t = tournaments[i.options.getString("tournament")];
    if (!t) return;

    t.penalties[user.id] = (t.penalties[user.id] || 0) + 1;
    saveTournaments();

    const dm = new EmbedBuilder()
      .setColor("#ff0000")
      .setTitle("# BANされました")
      .setDescription("## 不正行為が確認されました");

    user.send({ embeds: [dm] }).catch(() => {});
    return i.reply(`🚫 ${user.tag} をBANしました`);
  }

  if (sub === "ban_lifted") {
    const user = i.options.getUser("user");
    const t = tournaments[i.options.getString("tournament")];
    if (!t || !t.penalties[user.id])
      return i.reply({ content: "ℹ️ BANされていません。", ephemeral: true });

    delete t.penalties[user.id];
    saveTournaments();

    const dm = new EmbedBuilder()
      .setColor("#7CFC00")
      .setTitle("# BAN解除されました")
      .setDescription("## あなたのアピールが認められ、BANが解除されました！");

    user.send({ embeds: [dm] }).catch(() => {});
    return i.reply(`✅ ${user.tag} のBANを解除しました`);
  }
});

/* ===============================
   毎日DM通知
================================ */
setInterval(async () => {
  for (const name in tournaments) {
    const t = tournaments[name];
    if (!t.startAt || t.closed) continue;

    const days = Math.ceil((t.startAt - Date.now()) / 86400000);
    if (days < 0) {
      t.closed = true;
      saveTournaments();
      continue;
    }

    t.daysLeft = days;
    saveTournaments();

    for (const uid of t.entries) {
      const u = await client.users.fetch(uid).catch(() => null);
      if (!u) continue;

      const embed = new EmbedBuilder()
        .setColor("#00c8ff")
        .setTitle(`# 「${name}」開催まで`)
        .setDescription(`## あと **${days}日** です！`);

      u.send({ embeds: [embed] }).catch(() => {});
    }
  }
}, 86400000);

client.login(TOKEN);
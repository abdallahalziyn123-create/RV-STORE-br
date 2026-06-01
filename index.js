const fs = require("fs");
const config = require("./config.json");
const TOKEN = process.env.TOKEN || config.TOKEN;
const {
  Client, GatewayIntentBits, EmbedBuilder,
  ActionRowBuilder, StringSelectMenuBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  PermissionsBitField, Partials, ButtonBuilder, ButtonStyle
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildPresences,
  ],
  partials: [Partials.GuildMember],
});

client.once("ready", () => {
  console.log("✅ أبشرك، اشتغل البوت.");
});

client.on("messageCreate", async (message) => {
  if (!message.content.startsWith("نداء") || message.author.bot) return;

  const allowedRoleId = config.allowedRoleId;
  const member = message.guild.members.cache.get(message.author.id);

  if (!member.roles.cache.has(allowedRoleId)) {
    return await message.reply({ content: "❗ ليس لديك صلاحية لأستخدام هذا الامر!", flags: 64 });
  }

  if (!message.member.permissions.has(PermissionsBitField.Flags.Administrator)) {
    return await message.reply({ content: "❗ ليس لديك صلاحية لأستخدام هذا الامر!", flags: 64 });
  }

  const embed = new EmbedBuilder()
    .setColor("#341db6")
    .setTitle("💻 لوحة تحكم البرودكاست")
    .setImage(config.image)
    .setDescription("> 🗨️ الرجاء اختيار نوع الارسال للاعضاء.");

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId("broadcast_select")
    .setPlaceholder("📢 اختر نوع البرودكاست")
    .addOptions([
      { label: "ارسل للجميع", value: "modal_all", emoji: { id: "1346579632559755316" } },
      { label: "ارسل للمتصلين", value: "modal_online", emoji: { id: "1346579632559755316" } },
      { label: "ارسل للغير المتصلين", value: "modal_offline", emoji: { id: "1346579632559755316" } },
      { label: "ارسل لرتبة معينة", value: "modal_by_role", emoji: { id: "1346579632559755316" } },
      { label: "ارسل لشخص معين", value: "modal_to_user", emoji: { id: "1346579632559755316" } },
      { label: "ارسل لروم معين", value: "modal_channel", emoji: { id: "1346579632559755316" } },
    ]);

  const row = new ActionRowBuilder().addComponents(selectMenu);
  await message.reply({ embeds: [embed], components: [row], flags: 64 });
});

client.on("interactionCreate", async (interaction) => {
  try {
    if (interaction.isStringSelectMenu() && interaction.customId === "broadcast_select") {
      const selectedValue = interaction.values[0];

      const modal = new ModalBuilder()
        .setCustomId(selectedValue)
        .setTitle("🗨️ اكتب رسالتك");

      const messageInput = new TextInputBuilder()
        .setCustomId("messageInput")
        .setLabel("💭 اكتب رسالتك هنا")
        .setStyle(TextInputStyle.Paragraph);

      if (selectedValue === "modal_by_role") {
        const roleIdInput = new TextInputBuilder()
          .setCustomId("roleIdInput")
          .setLabel("🎯 اكتب ايدي الرتبة")
          .setStyle(TextInputStyle.Short);

        modal.addComponents(
          new ActionRowBuilder().addComponents(roleIdInput),
          new ActionRowBuilder().addComponents(messageInput)
        );
      } else if (selectedValue === "modal_to_user") {
        const userIdInput = new TextInputBuilder()
          .setCustomId("userIdInput")
          .setLabel("👤 اكتب ايدي الشخص")
          .setStyle(TextInputStyle.Short);

        modal.addComponents(
          new ActionRowBuilder().addComponents(userIdInput),
          new ActionRowBuilder().addComponents(messageInput)
        );
      } else if (selectedValue === "modal_channel") {
        const channelIdInput = new TextInputBuilder()
          .setCustomId("channelIdInput")
          .setLabel("📢 اكتب ايدي الروم")
          .setStyle(TextInputStyle.Short);

        modal.addComponents(
          new ActionRowBuilder().addComponents(channelIdInput),
          new ActionRowBuilder().addComponents(messageInput)
        );
      } else {
        modal.addComponents(new ActionRowBuilder().addComponents(messageInput));
      }

      await interaction.showModal(modal);
    }

    if (interaction.isModalSubmit()) {
      const messageText = interaction.fields.getTextInputValue("messageInput");
      const guild = interaction.guild;
      if (!guild) return;

      await interaction.deferReply({ flags: 64 });

      if (interaction.customId === "modal_channel") {
        const channelId = interaction.fields.getTextInputValue("channelIdInput");
        const channel = guild.channels.cache.get(channelId);
        if (!channel) {
          return interaction.editReply({ content: `❌ الروم غير موجود أو خطأ في الايدي.`, flags: 64 });
        }

        const embed = new EmbedBuilder()
          .setColor("#341db6")
          .setAuthor({ name: `📢 رسالة من ${guild.name}`, iconURL: config.image })
          .setDescription(messageText)
          .setTimestamp();

        await channel.send({ embeds: [embed] });

        const logChannelId = config.logChannelId;
        const logChannel = guild.channels.cache.get(logChannelId);
        if (logChannel) {
          const logEmbed = new EmbedBuilder()
            .setTitle("📬 تم الإرسال لروم")
            .setColor("#2ecc71")
            .addFields(
              { name: "📢 الروم", value: `${channel.name} (${channelId})`, inline: true },
              { name: "👤 المرسل", value: interaction.user.tag, inline: true },
            )
            .setTimestamp();
          await logChannel.send({ embeds: [logEmbed] });
        }

        return interaction.editReply({ content: `✅ تم إرسال الرسالة إلى الروم ${channel.name}`, flags: 64 });
      }

      let membersToSend;

      if (interaction.customId === "modal_all") {
        membersToSend = guild.members.cache.filter(m => !m.user.bot);
      } else if (interaction.customId === "modal_online") {
        membersToSend = guild.members.cache.filter(m => !m.user.bot && m.presence && m.presence.status !== "offline");
      } else if (interaction.customId === "modal_offline") {
        membersToSend = guild.members.cache.filter(m => !m.user.bot && (!m.presence || m.presence.status === "offline"));
      } else if (interaction.customId === "modal_by_role") {
        const roleId = interaction.fields.getTextInputValue("roleIdInput");
        const role = guild.roles.cache.get(roleId);
        if (!role) {
          return interaction.editReply({ content: `❌ الرتبة غير موجودة أو خطأ في الايدي.`, flags: 64 });
        }
        membersToSend = role.members.filter(m => !m.user.bot);
      } else if (interaction.customId === "modal_to_user") {
        const userId = interaction.fields.getTextInputValue("userIdInput");
        const member = await guild.members.fetch(userId).catch(() => null);
        if (!member || member.user.bot) {
          return interaction.editReply({ content: `❌ العضو غير موجود أو غير صالح.`, flags: 64 });
        }
        membersToSend = [member];
      }

      await sendDMs([...membersToSend.values ? membersToSend.values() : membersToSend], messageText, guild, interaction);
    }
  } catch (error) {
    console.error("❌ حدث خطأ في interactionCreate:", error);
  }
});

async function sendDMs(members, messageText, guild, interaction) {
  const imageURL = "https://cdn.discordapp.com/icons/1436712094190801080/2f656abeff964a868dd8723eecb5d258.webp?size=1024";
  const avatarIcon = "https://cdn.discordapp.com/icons/1436712094190801080/2f656abeff964a868dd8723eecb5d258.webp?size=1024";
  const ticketChannelURL = "https://discord.com/channels/1436712094190801080/1436726638946685021";

  const successful = [];
  const failed = [];

  for (const member of members) {
    try {
      const embed = new EmbedBuilder()
        .setColor("#341db6")
        .setAuthor({ name: `📢رسالة من Rv Store`, iconURL: avatarIcon })
        .setDescription(messageText)
        .setThumbnail(imageURL)
        .setFooter({ text: ` مرسل من ${guild.name}`, iconURL: avatarIcon });

      const { ButtonStyle } = require("discord.js");

const button = new ActionRowBuilder().addComponents(
  new ButtonBuilder()
    .setLabel("افتح التذكرة") // نص الزر
    .setStyle(ButtonStyle.Link) // نوع الزر رابط
    .setURL("https://discord.com/channels/1436712094190801080/1436726638946685021") // الرابط الصحيح
);

      await member.send({ embeds: [embed], components: [button] });
      successful.push(member.user.tag);
      console.log(`✅ تم الإرسال إلى ${member.user.tag}`);
    } catch (err) {
      if (err.code === 50007) {
        failed.push({ tag: member.user.tag, reason: "الخاص مقفل" });
      } else {
        failed.push({ tag: member.user.tag, reason: err.message });
      }
      console.log(`❌ لم يتمكن من الارسال لـ ${member.user.tag} (${err.code || err.message})`);
    }
  }

  const logChannelId = config.logChannelId;
  const logChannel = guild.channels.cache.get(logChannelId);
  if (!logChannel) return console.log("⚠️ لم يتم العثور على روم اللوق.");

  const logEmbed = new EmbedBuilder()
    .setTitle("📬 تقرير البرودكاست")
    .setColor(failed.length > 0 ? "#e74c3c" : "#2ecc71")
    .addFields(
      { name: "📊 العدد الكلي", value: `${members.length}`, inline: true },
      { name: "✅ تم الإرسال", value: `${successful.length}`, inline: true },
      { name: "❌ لم يتم الإرسال", value: `${failed.length}`, inline: true },
    )
    .setTimestamp();

  if (successful.length > 0 && successful.length <= 10) {
    logEmbed.addFields({ name: "✅ المستلمين", value: successful.join("\n") });
  }
  if (failed.length > 0 && failed.length <= 10) {
    logEmbed.addFields({ name: "❌ الغير مستلمين", value: failed.map(f => `${f.tag} (${f.reason})`).join("\n") });
  }

  await logChannel.send({ embeds: [logEmbed] });

  await interaction.editReply({
    content: `✅ تم إرسال الرسائل!\n📊 **تم الإرسال:** ${successful.length}\n❌ **فشل الإرسال:** ${failed.length}`,
    flags: 64
  });

  console.log("📊 تم إرسال التقرير إلى روم اللوق.");
}

client.login(TOKEN);

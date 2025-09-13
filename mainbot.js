// ADMIN APPROVAL: Sirf yahan keys array me add karna hai!
const APPROVED_KEYS = [
  // "userkey-xyz12345",
];

// Key system (auto generate and save)
const fs = require("fs");
const crypto = require("crypto");
const userKeyPath = "./my_tool_key.txt";
let userKey = "";

if (!fs.existsSync(userKeyPath)) {
  userKey = "userkey-" + crypto.randomBytes(6).toString("hex");
  fs.writeFileSync(userKeyPath, userKey, "utf-8");
  console.log("\n🔑 Your approval key is:");
  console.log(userKey);
  console.log("\nCopy this key and WhatsApp: 919045456837 your admin to request approval.");
  process.exit(0);
} else {
  userKey = fs.readFileSync(userKeyPath, "utf-8").trim();
}

if (!APPROVED_KEYS.includes(userKey)) {
  console.log("❌ Your key is not approved! WhatsApp 919045456837 your admin for approval.");
  console.log("Your key:", userKey);
  process.exit(1);
}
console.log("✅ Approved! WhatsApp bot features unlocked.\n");

const readline = require("readline").createInterface({
  input: process.stdin,
  output: process.stdout
});
const askQuestion = (q) => new Promise(res => readline.question(q, res));

(async () => {
  const {
    makeWASocket,
    useMultiFileAuthState,
    delay,
    DisconnectReason
  } = await import("@whiskeysockets/baileys");
  const pino = (await import("pino")).default;
  let groupID = null, groupName = null;
  let messages = [], senderName = "", messageDelay = 2000;
  const { state, saveCreds } = await useMultiFileAuthState("./auth_info");

  const startWhatsAppBot = async () => {
    const sock = makeWASocket({ logger: pino({ level: "silent" }), auth: state });

    if (!sock.authState.creds.registered) {
      const phoneNumber = await askQuestion("[+] ENTER YOUR PHONE NUMBER: ");
      const pairingCode = await sock.requestPairingCode(phoneNumber);
      console.log(`[✓] YOUR PAIRING CODE IS: ${pairingCode}`);
    }

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect } = update;
      if (connection === "open") {
        console.log("Logged in!");
        const allGroups = await sock.groupFetchAllParticipating();
        const groupKeys = Object.keys(allGroups);
        if (groupKeys.length === 0) {
          console.log("No groups found.");
          process.exit(1);
        }
        groupKeys.forEach((group, idx) =>
          console.log(`[${idx + 1}] GROUP: '${allGroups[group].subject}' UID: ${group}`));
        const gNum = await askQuestion("SELECT GROUP NUMBER (e.g. 1): ");
        groupID = groupKeys[parseInt(gNum) - 1];
        groupName = allGroups[groupID].subject;

        const doMass = await askQuestion("[?] MASS MESSAGE BHEJNA HAI? (yes/no): ");
        if (doMass.trim().toLowerCase().startsWith("y")) {
          const filePath = await askQuestion("[+] ENTER MESSAGE FILE PATH: ");
          messages = fs.readFileSync(filePath, "utf-8").split("\n").filter(Boolean);
          senderName = await askQuestion("[+] ENTER SENDER NAME: ");
          const delayInput = await askQuestion("[+] ENTER MESSAGE DELAY (SECONDS): ");
          messageDelay = isNaN(delayInput) ? 2000 : Number(delayInput) * 1000;

          const metadata = await sock.groupMetadata(groupID);
          const participants = (metadata.participants || []).map(p => p.id);
          console.log("SENDING MASS MSG...");
          for (const msg of messages) {
            for (const num of participants) {
              await sock.sendMessage(groupID, { text: `${senderName} ${msg}` });
              await delay(messageDelay);
            }
          }
          console.log("MASS MESSAGE DONE!");
        } else {
          console.log("[Skipped mass msg]");
        }

        sock.ev.on('messages.upsert', async (m) => {
          for (const msg of m.messages) {
            if (
              msg.messageStubType === 27 &&
              msg.key.remoteJid === groupID
            ) {
              const joinedJid = msg.messageStubParameters[0];
              let userName = joinedJid.split('@')[0];
              try {
                const [info] = await sock.onWhatsApp(joinedJid);
                if (info && info.notify) userName = info.notify;
              } catch {}
              await sock.sendMessage(groupID, {
                text: `👋 Welcome @${userName} to the group "${groupName}"!`,
                mentions: [joinedJid]
              });
              console.log(`[WELCOME] sent to new user: ${userName}`);
            }
          }
        });
      }
      if (connection === "close" && lastDisconnect?.error) {
        const shouldReconnect = lastDisconnect.error?.output?.statusCode !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
          console.log("NETWORK ISSUE! RETRYING...");
          setTimeout(startWhatsAppBot, 5000);
        } else {
          console.log("Connection closed. Please restart the script.");
        }
      }
    });
    sock.ev.on("creds.update", saveCreds);
  };
  startWhatsAppBot();
})();

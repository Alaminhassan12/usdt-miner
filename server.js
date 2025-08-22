require('dotenv').config();
const express = require('express');
const cors = require('cors');
const TelegramBot = require('node-telegram-bot-api');
const admin = require('firebase-admin');

// --- INITIALIZATION ---

// Initialize Firebase Admin SDK
// Decode the base64 encoded service account key
const serviceAccount = JSON.parse(Buffer.from(process.env.FIREBASE_CONFIG, 'base64').toString('ascii'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

// Initialize Express App
const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public')); // Serve the Mini App files

// Initialize Telegram Bot
const bot = new TelegramBot(process.env.BOT_TOKEN, { polling: true });
const WEB_APP_URL = process.env.BASE_URL;

// --- TELEGRAM BOT LOGIC ---

bot.onText(/\/start(?: (.+))?/, async (msg, match) => {
    const chatId = msg.chat.id;
    const userId = msg.from.id.toString();
    const referrerId = match ? match[1] : null;

    const userRef = db.collection('users').doc(userId);
    const userDoc = await userRef.get();

    if (!userDoc.exists) {
        // New user
        await userRef.set({
            userId: userId,
            username: msg.from.username || `user${userId}`,
            balance: 0,
            diamonds: 0,
            referrals: 0,
            referrer: referrerId || null,
            wallet: null,
            last_claim: null,
            joined: admin.firestore.FieldValue.serverTimestamp()
        });

        if (referrerId) {
            const referrerRef = db.collection('users').doc(referrerId);
            const referrerDoc = await referrerRef.get();
            if (referrerDoc.exists) {
                // Update referrer's diamond balance and referral count
                await referrerRef.update({
                    diamonds: admin.firestore.FieldValue.increment(2), // +2 diamonds
                    referrals: admin.firestore.FieldValue.increment(1)
                });
                bot.sendMessage(referrerId, `🎉 You have a new referral! You earned 2 diamonds (0.02 USDT).`);
            }
        }
    }

    const keyboard = {
        inline_keyboard: [
            [{ text: 'Open USDT Miner 🚀', web_app: { url: WEB_APP_URL } }]
        ]
    };

    bot.sendMessage(chatId, "Welcome to the USDT Miner Bot! Tap the button below to start mining.", {
        reply_markup: keyboard
    });
});

// --- API ENDPOINTS FOR MINI APP ---

// Get user data
app.get('/api/user/:userId', async (req, res) => {
    try {
        const userId = req.params.userId;
        const userRef = db.collection('users').doc(userId);
        const doc = await userRef.get();
        if (!doc.exists) {
            return res.status(404).send('User not found');
        }
        res.status(200).json(doc.data());
    } catch (error) {
        res.status(500).send('Server error');
    }
});

// Handle tap-to-mine
app.post('/api/mine', async (req, res) => {
    const { userId, taps } = req.body;
    if (!userId || !taps) {
        return res.status(400).send('User ID and taps are required');
    }
    try {
        const userRef = db.collection('users').doc(userId);
        await userRef.update({
            diamonds: admin.firestore.FieldValue.increment(taps)
        });
        res.status(200).send('Mining successful');
    } catch (error) {
        res.status(500).send('Server error');
    }
});

// Handle daily bonus claim
app.post('/api/claim_bonus', async (req, res) => {
    const { userId } = req.body;
    try {
        const userRef = db.collection('users').doc(userId);
        const doc = await userRef.get();
        if (!doc.exists) {
            return res.status(404).send('User not found');
        }
        const userData = doc.data();
        const now = new Date();
        if (userData.last_claim) {
            const lastClaimDate = userData.last_claim.toDate();
            const diffHours = (now - lastClaimDate) / (1000 * 60 * 60);
            if (diffHours < 24) {
                return res.status(400).send('You can only claim the daily bonus once every 24 hours.');
            }
        }
        await userRef.update({
            diamonds: admin.firestore.FieldValue.increment(50),
            last_claim: admin.firestore.Timestamp.fromDate(now)
        });
        res.status(200).json({ message: 'Bonus claimed!', newDiamonds: userData.diamonds + 50 });
    } catch (error) {
        res.status(500).send('Server error');
    }
});

// Handle withdrawal request
app.post('/api/withdraw', async (req, res) => {
    const { userId, amount, wallet } = req.body;
    try {
        const userRef = db.collection('users').doc(userId);
        const doc = await userRef.get();
        if (!doc.exists) {
            return res.status(404).send('User not found');
        }
        const userData = doc.data();
        if (userData.diamonds < amount) {
            return res.status(400).send('Insufficient diamonds');
        }
        
        // Deduct diamonds and create withdrawal request
        await userRef.update({
            diamonds: admin.firestore.FieldValue.increment(-amount)
        });

        await db.collection('withdraw_requests').add({
            userId,
            amount,
            wallet,
            status: 'pending',
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        
        // Notify user via bot
        bot.sendMessage(userId, `Your withdrawal request for ${amount} diamonds to ${wallet} has been submitted.`);
        
        res.status(200).send('Withdrawal request submitted');
    } catch (error) {
        res.status(500).send('Server error');
    }
});

// Get leaderboard
app.get('/api/leaderboard', async (req, res) => {
    try {
        const snapshot = await db.collection('users').orderBy('diamonds', 'desc').limit(10).get();
        const leaderboard = snapshot.docs.map(doc => ({
            username: doc.data().username,
            diamonds: doc.data().diamonds
        }));
        res.status(200).json(leaderboard);
    } catch (error) {
        res.status(500).send('Server error');
    }
});


// --- START SERVER ---
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});
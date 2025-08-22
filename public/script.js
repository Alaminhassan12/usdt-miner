document.addEventListener('DOMContentLoaded', () => {
    const tg = window.Telegram.WebApp;
    tg.expand(); // অ্যাপটি সম্পূর্ণ স্ক্রিনে দেখানোর জন্য

    const pages = document.querySelectorAll('.page');
    const navButtons = document.querySelectorAll('.bottom-nav button');

    // টেলিগ্রাম থেকে ব্যবহারকারীর ডেটা পাওয়া
    const userData = tg.initDataUnsafe.user;
    const userId = userData.id.toString();
    const botUsername = "BNB_ern_bot"; // আপনার বটের ইউজারনেম

    let userBalance = 0;

    // --- পেজ নেভিগেশন ---
    function showPage(pageId) {
        pages.forEach(page => {
            page.classList.toggle('active', page.id === pageId);
        });
        // লিডারবোর্ড পেজ দেখালে ডেটা লোড করবে
        if (pageId === 'leaderboard-page') fetchLeaderboard();
    }

    navButtons.forEach(button => {
        button.addEventListener('click', () => {
            const pageId = button.getAttribute('data-page');
            showPage(pageId);
        });
    });

    // --- API কল ---
    const API_BASE_URL = ''; // যেহেতু ব্যাকএন্ড একই ডোমেইনে আছে

    // ব্যবহারকারীর ডেটা সার্ভার থেকে আনার জন্য ফাংশন
    async function fetchUserData() {
        try {
            const response = await fetch(`${API_BASE_URL}/api/user/${userId}`);
            if (!response.ok) throw new Error('Failed to fetch user data');
            const data = await response.json();
            updateDashboard(data); // ড্যাশবোর্ড আপডেট করা
        } catch (error) {
            console.error(error);
        }
    }

    // লিডারবোর্ডের ডেটা আনার জন্য ফাংশন
    async function fetchLeaderboard() {
        try {
            const response = await fetch(`${API_BASE_URL}/api/leaderboard`);
            const leaderboardData = await response.json();
            const list = document.getElementById('leaderboard-list');
            list.innerHTML = ''; // পুরোনো লিস্ট খালি করা
            leaderboardData.forEach(user => {
                const item = document.createElement('li');
                item.innerHTML = `<span>${user.username}</span><span>${user.diamonds} 💎</span>`;
                list.appendChild(item);
            });
        } catch (error) {
            console.error('Failed to fetch leaderboard:', error);
        }
    }


    // --- UI আপডেট ---
    function updateDashboard(data) {
        userBalance = data.diamonds;
        document.getElementById('username-display').textContent = `Welcome, ${data.username}!`;
        document.getElementById('balance-display').textContent = `${data.diamonds} 💎`;
        document.getElementById('referral-link').value = `https://t.me/${botUsername}?start=${userId}`;
        document.getElementById('referral-count').textContent = data.referrals;
    }

    // --- ইভেন্ট লিসেনার ---
    // মাইনিং বাটনে ক্লিক করলে
    document.getElementById('mine-button').addEventListener('click', () => {
        userBalance++;
        document.getElementById('balance-display').textContent = `${userBalance} 💎`;

        // প্রতি ক্লিকে সার্ভারে ডেটা না পাঠিয়ে, একটি ব্যাচ হিসেবে পাঠানো যেতে পারে
        // এটি একটি সহজ বাস্তবায়ন। ভালো পারফরম্যান্সের জন্য নির্দিষ্ট সময় পর পর আপডেট পাঠানো যেতে পারে।
        fetch(`${API_BASE_URL}/api/mine`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId, taps: 1 }),
        });
    });

    // ডেইলি বোনাস বাটনে ক্লিক করলে
    document.getElementById('daily-bonus-button').addEventListener('click', async () => {
        try {
            const response = await fetch(`${API_BASE_URL}/api/claim_bonus`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId }),
            });
            const result = await response.json();
            if (response.ok) {
                alert('Bonus of 50 diamonds claimed!');
                fetchUserData(); // ডেটা রিফ্রেশ করা
            } else {
                alert(result.message || 'Could not claim bonus.');
            }
        } catch (error) {
            console.error('Failed to claim bonus:', error);
        }
    });

    // উইথড্র ফর্ম সাবমিট করলে
    document.getElementById('withdraw-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const wallet = document.getElementById('usdt-address').value;
        const amount = parseInt(document.getElementById('withdraw-amount').value, 10);

        if (amount > userBalance) {
            alert('Insufficient balance.');
            return;
        }

        try {
            const response = await fetch(`${API_BASE_URL}/api/withdraw`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, amount, wallet }),
            });
            if (response.ok) {
                alert('Withdrawal request submitted!');
                fetchUserData(); // ডেটা রিফ্রেশ করা
                showPage('dashboard');
            } else {
                alert('Failed to submit request.');
            }
        } catch (error)
        {
            console.error('Withdrawal error:', error);
        }
    });

    // রেফারেল লিঙ্ক কপি বাটনে ক্লিক করলে
    document.getElementById('copy-link-button').addEventListener('click', () => {
        const linkInput = document.getElementById('referral-link');
        linkInput.select();
        document.execCommand('copy');
        alert('Referral link copied!');
    });


    // --- প্রাথমিক লোড ---
    // অ্যাপটি লোড হওয়ার সাথে সাথে ব্যবহারকারীর ডেটা আনা হবে
    fetchUserData();
});
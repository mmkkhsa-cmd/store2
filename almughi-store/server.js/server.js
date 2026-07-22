const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// الاتصال بقاعدة البيانات SQLite
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) console.error('❌ خطأ في قاعدة البيانات:', err.message);
    else console.log('📦 تم الاتصال بقاعدة البيانات SQLite بنجاح.');
});

// إنشاء جدول الطلبات
db.run(`
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        categoryTitle TEXT,
        itemName TEXT,
        amount TEXT,
        userId TEXT,
        status TEXT DEFAULT 'Pending',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

// إرسال إشعار تليجرام
async function sendTelegramNotification(order) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;

    if (!token || token.includes('ضع_توكن')) return;

    const message = `
🚀 *طلب شحن جديد! (#${order.id})*
------------------------
📂 *القسم:* ${order.categoryTitle}
🎮 *الخدمة:* ${order.itemName}
💎 *الباقة:* ${order.amount}
🆔 *معرف الزبون:* \`${order.userId}\`
⏰ *الوقت:* ${new Date().toLocaleString('ar-LY')}
    `;

    try {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'Markdown' })
        });
    } catch (err) {
        console.error('❌ خطأ في إشعار تليجرام:', err.message);
    }
}

/* ================= API Routes ================= */

// 1. استقبال طلب زبون جديد
app.post('/api/orders', (req, res) => {
    const { categoryTitle, itemName, amount, userId } = req.body;

    if (!itemName || !amount || !userId) {
        return res.status(400).json({ success: false, message: 'جميع الحقول مطلوبة!' });
    }

    const query = `INSERT INTO orders (categoryTitle, itemName, amount, userId) VALUES (?, ?, ?, ?)`;
    db.run(query, [categoryTitle, itemName, amount, userId], function (err) {
        if (err) {
            return res.status(500).json({ success: false, message: 'خطأ في حفظ الطلب.' });
        }

        const newOrder = { id: this.lastID, categoryTitle, itemName, amount, userId };
        sendTelegramNotification(newOrder);

        res.status(200).json({ success: true, message: 'تم إرسال الطلب بنجاح!', orderId: this.lastID });
    });
});

// 2. جلب جميع الطلبات للوحة الأدمن
app.get('/api/admin/orders', (req, res) => {
    db.all(`SELECT * FROM orders ORDER BY id DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ success: false, error: err.message });
        res.json({ success: true, orders: rows });
    });
});

// 3. تحديث حالة الطلب
app.patch('/api/admin/orders/:id', (req, res) => {
    const { id } = req.params;
    const { status } = req.body;

    db.run(`UPDATE orders SET status = ? WHERE id = ?`, [status, id], function (err) {
        if (err) return res.status(500).json({ success: false });
        res.json({ success: true, message: 'تم تحديث حالة الطلب' });
    });
});

// تشغيل السيرفر
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 السيرفر يعمل على: http://localhost:${PORT}`);
    console.log(`👨‍💻 لوحة الأدمن: http://localhost:${PORT}/admin.html`);
});
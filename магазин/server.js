require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// PostgreSQL байланысы
const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === 'true'
});

// JWT токенді тексеру функциясы
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Токен жоқ' });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Токен жарамсыз' });
        }
        req.user = user;
        next();
    });
};

// ============ API ЭНДПОИНТТАРЫ ============

// 1. Тіркелу
app.post('/api/register', async (req, res) => {
    try {
        const { username, name, password, storeName } = req.body;

        // Валидация
        if (!username || !name || !password || !storeName) {
            return res.status(400).json({ error: 'Барлық өрістерді толтырыңыз' });
        }

        if (password.length < 6) {
            return res.status(400).json({ error: 'Құпия сөз кемінде 6 таңба болуы керек' });
        }

        // Пайдаланушы бар-жоғын тексеру
        const userCheck = await pool.query(
            'SELECT id FROM users WHERE username = $1',
            [username]
        );

        if (userCheck.rows.length > 0) {
            return res.status(400).json({ error: 'Бұл логин бойынша тіркелгі бар' });
        }

        // Құпия сөзді хэштеу
        const hashedPassword = await bcrypt.hash(password, 10);

        // Жаңа пайдаланушыны сақтау
        const result = await pool.query(
            `INSERT INTO users (username, name, password, store_name, avatar_letter, registered_date)
             VALUES ($1, $2, $3, $4, $5, NOW())
             RETURNING id, username, name, store_name, avatar_letter, registered_date`,
            [username, name, hashedPassword, storeName, name.charAt(0).toUpperCase()]
        );

        const user = result.rows[0];

        // JWT токен жасау
        const token = jwt.sign(
            { id: user.id, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: '30d' }
        );

        res.json({
            message: 'Тіркелу сәтті',
            user: {
                id: user.id,
                username: user.username,
                name: user.name,
                storeName: user.store_name,
                avatarLetter: user.avatar_letter,
                registeredDate: user.registered_date
            },
            token
        });

    } catch (error) {
        console.error('Тіркеу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 2. Кіру
app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ error: 'Логин мен құпия сөзді толтырыңыз' });
        }

        // Пайдаланушыны табу
        const result = await pool.query(
            'SELECT * FROM users WHERE username = $1',
            [username]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Қате логин немесе құпия сөз' });
        }

        const user = result.rows[0];

        // Құпия сөзді тексеру
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Қате логин немесе құпия сөз' });
        }

        // JWT токен жасау
        const token = jwt.sign(
            { id: user.id, username: user.username },
            process.env.JWT_SECRET,
            { expiresIn: '30d' }
        );

        res.json({
            message: 'Кіру сәтті',
            user: {
                id: user.id,
                username: user.username,
                name: user.name,
                storeName: user.store_name,
                avatarLetter: user.avatar_letter,
                registeredDate: user.registered_date
            },
            token
        });

    } catch (error) {
        console.error('Кіру қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 3. Профиль алу
app.get('/api/profile', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            'SELECT id, username, name, store_name, avatar_letter, registered_date FROM users WHERE id = $1',
            [userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Пайдаланушы табылмады' });
        }

        res.json({ user: result.rows[0] });

    } catch (error) {
        console.error('Профиль алу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 4. Киім қосу
app.post('/api/products', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, size, arrivalQuantity, arrivalPrice, isNumbered, isNosize } = req.body;

        const result = await pool.query(
            `INSERT INTO products (user_id, name, size, arrival_quantity, current_quantity, arrival_price, is_numbered, is_nosize)
             VALUES ($1, $2, $3, $4, $4, $5, $6, $7)
             RETURNING *`,
            [userId, name, size, arrivalQuantity, arrivalPrice, isNumbered || false, isNosize || false]
        );

        res.json({ product: result.rows[0] });

    } catch (error) {
        console.error('Киім қосу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 5. Киім тізімін алу
app.get('/api/products', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;

        const result = await pool.query(
            `SELECT * FROM products 
             WHERE user_id = $1 AND is_active = true
             ORDER BY created_at DESC`,
            [userId]
        );

        res.json({ products: result.rows });

    } catch (error) {
        console.error('Киім тізімін алу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 6. Сатылым жасау
app.post('/api/sales', authenticateToken, async (req, res) => {
    const client = await pool.connect();
    
    try {
        await client.query('BEGIN');
        const userId = req.user.id;
        const { productId, quantity, salePrice } = req.body;

        // Продуктты алу
        const productResult = await client.query(
            `SELECT * FROM products 
             WHERE id = $1 AND user_id = $2 AND is_active = true
             FOR UPDATE`,
            [productId, userId]
        );

        if (productResult.rows.length === 0) {
            throw new Error('Тауар табылмады');
        }

        const product = productResult.rows[0];

        if (product.current_quantity < quantity) {
            throw new Error('Қалған саны жеткіліксіз');
        }

        // Жаңа санын есептеу
        const newQuantity = product.current_quantity - quantity;
        const newSoldQuantity = product.sold_quantity + quantity;
        const revenue = quantity * salePrice;
        const profit = revenue - (quantity * product.arrival_price);

        // Продуктты жаңарту
        await client.query(
            `UPDATE products 
             SET current_quantity = $1, sold_quantity = $2, total_revenue = total_revenue + $3, total_profit = total_profit + $4
             WHERE id = $5`,
            [newQuantity, newSoldQuantity, revenue, profit, productId]
        );

        // Сатылымды тіркеу
        const saleResult = await client.query(
            `INSERT INTO sales (user_id, product_id, product_name, product_size, quantity, price, cost, revenue, profit, sale_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
             RETURNING *`,
            [userId, productId, product.name, product.size, quantity, salePrice, 
             product.arrival_price, revenue, profit]
        );

        await client.query('COMMIT');

        res.json({ 
            message: 'Сатылым сәтті тіркелді',
            sale: saleResult.rows[0],
            updatedProduct: { ...product, current_quantity: newQuantity, sold_quantity: newSoldQuantity }
        });

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Сатылым қатесі:', error);
        res.status(400).json({ error: error.message });

    } finally {
        client.release();
    }
});

// 7. Сатылым тарихын алу
app.get('/api/sales', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;
        const { period = 'today' } = req.query;

        let dateFilter = '';
        switch (period) {
            case 'today':
                dateFilter = "AND sale_date >= CURRENT_DATE";
                break;
            case 'week':
                dateFilter = "AND sale_date >= CURRENT_DATE - INTERVAL '7 days'";
                break;
            case 'month':
                dateFilter = "AND sale_date >= CURRENT_DATE - INTERVAL '30 days'";
                break;
            default:
                dateFilter = "";
        }

        const result = await pool.query(
            `SELECT * FROM sales 
             WHERE user_id = $1 ${dateFilter}
             ORDER BY sale_date DESC`,
            [userId]
        );

        res.json({ sales: result.rows });

    } catch (error) {
        console.error('Сатылым тарихын алу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// 8. Статистика алу
app.get('/api/stats', authenticateToken, async (req, res) => {
    try {
        const userId = req.user.id;

        // Негізгі статистика
        const statsResult = await pool.query(
            `SELECT 
                COALESCE(SUM(current_quantity), 0) as remaining_products,
                COALESCE(SUM(sold_quantity), 0) as total_sold,
                COALESCE(SUM(arrival_price * arrival_quantity), 0) as total_cost,
                COALESCE(SUM(total_profit), 0) as total_profit
             FROM products 
             WHERE user_id = $1 AND is_active = true`,
            [userId]
        );

        // Күнделікті сатылым
        const todaySalesResult = await pool.query(
            `SELECT COALESCE(SUM(revenue), 0) as today_revenue,
                    COALESCE(SUM(profit), 0) as today_profit
             FROM sales 
             WHERE user_id = $1 AND sale_date >= CURRENT_DATE`,
            [userId]
        );

        res.json({
            mainStats: statsResult.rows[0],
            todayStats: todaySalesResult.rows[0]
        });

    } catch (error) {
        console.error('Статистика алу қатесі:', error);
        res.status(500).json({ error: 'Сервер қатесі' });
    }
});

// Серверді бастау
app.listen(port, () => {
    console.log(`Сервер ${port} портында жұмыс істейді`);
});
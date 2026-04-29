const mysql = require('mysql2/promise');
require('dotenv').config();

// Railway provides MYSQL_URL as a single connection string
// Format: mysql://user:password@host:port/database
// We support both individual env vars and the combined URL
const getDbConfig = () => {
    if (process.env.MYSQL_URL) {
        try {
            const url = new URL(process.env.MYSQL_URL);
            const config = {
                host: url.hostname,
                user: decodeURIComponent(url.username),
                password: decodeURIComponent(url.password),
                database: url.pathname.slice(1), // remove leading '/'
                port: parseInt(url.port) || 3306,
            };
            console.log(`📦 DB Config: host=${config.host}, port=${config.port}, user=${config.user}, database=${config.database}`);
            return config;
        } catch (err) {
            console.error('❌ Failed to parse MYSQL_URL:', err.message);
            console.error('   MYSQL_URL value starts with:', process.env.MYSQL_URL.substring(0, 20) + '...');
            process.exit(1);
        }
    }
    return {
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || 'root',
        database: process.env.DB_NAME || 'placement_portal',
        port: parseInt(process.env.DB_PORT) || 3306,
    };
};

const dbConfig = getDbConfig();

const pool = mysql.createPool({
    ...dbConfig,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
});

const initDatabase = async () => {
    console.log('🔌 Connecting to database...');

    const connectionConfig = { ...dbConfig };

    if (!process.env.MYSQL_URL) {
        // Local dev: create database if needed
        delete connectionConfig.database;
    }

    let connection;
    try {
        connection = await mysql.createConnection(connectionConfig);
        console.log('✅ Database connection established');
    } catch (err) {
        console.error('❌ Database connection failed:', err.message);
        console.error('   Error code:', err.code);
        throw err;
    }

    if (!process.env.MYSQL_URL) {
        // Only create database in local dev
        await connection.query('CREATE DATABASE IF NOT EXISTS `' + (process.env.DB_NAME || 'placement_portal') + '`');
        await connection.query('USE `' + (process.env.DB_NAME || 'placement_portal') + '`');
    }

    // Users table
    await connection.execute(`
        CREATE TABLE IF NOT EXISTS users (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            email VARCHAR(255) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            role ENUM('student', 'employer', 'placement_officer', 'admin') NOT NULL DEFAULT 'student',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Jobs table
    await connection.execute(`
        CREATE TABLE IF NOT EXISTS jobs (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            description TEXT,
            location VARCHAR(255),
            salary VARCHAR(100),
            requirements TEXT,
            company_id INT NOT NULL,
            company_name VARCHAR(255),
            status ENUM('open', 'closed') DEFAULT 'open',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (company_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);

    // Applications table
    await connection.execute(`
        CREATE TABLE IF NOT EXISTS applications (
            id INT AUTO_INCREMENT PRIMARY KEY,
            job_id INT NOT NULL,
            student_id INT NOT NULL,
            student_name VARCHAR(255),
            status ENUM('applied', 'shortlisted', 'accepted', 'rejected') DEFAULT 'applied',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `);

    // Placements table
    await connection.execute(`
        CREATE TABLE IF NOT EXISTS placements (
            id INT AUTO_INCREMENT PRIMARY KEY,
            student_id INT NOT NULL,
            student_name VARCHAR(255),
            job_id INT NOT NULL,
            job_title VARCHAR(255),
            company_name VARCHAR(255),
            salary_offered VARCHAR(100),
            date_of_placement TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            placement_officer_name VARCHAR(255),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
        )
    `);

    await connection.end();
    console.log('✅ Database initialized successfully');
};

module.exports = { pool, initDatabase };
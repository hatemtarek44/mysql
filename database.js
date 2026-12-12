const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || '127.0.0.1';
const connectionOptions = {
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    dateStrings: true,
    allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(host)
};

const pool = mysql.createPool({
    ...connectionOptions,
    database: 'retail_store',
    connectionLimit: 10
});

async function setupDatabase() {
    const connection = await mysql.createConnection(connectionOptions);
    try {
        await connection.query('CREATE DATABASE IF NOT EXISTS retail_store');
    } finally {
        await connection.end();
    }

    await pool.query(`
        CREATE TABLE IF NOT EXISTS Suppliers (
            SupplierID INT AUTO_INCREMENT PRIMARY KEY,
            SupplierName VARCHAR(255) NOT NULL,
            ContactNumber TEXT NOT NULL
        ) ENGINE=InnoDB
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS Products (
            ProductID INT AUTO_INCREMENT PRIMARY KEY,
            ProductName VARCHAR(255),
            Price DECIMAL(10, 2) NOT NULL,
            StockQuantity INT NOT NULL,
            SupplierID INT NOT NULL,
            FOREIGN KEY (SupplierID) REFERENCES Suppliers(SupplierID)
        ) ENGINE=InnoDB
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS Sales (
            SaleID INT AUTO_INCREMENT PRIMARY KEY,
            ProductID INT NOT NULL,
            QuantitySold INT NOT NULL,
            SaleDate DATE NOT NULL,
            FOREIGN KEY (ProductID) REFERENCES Products(ProductID)
        ) ENGINE=InnoDB
    `);
}

module.exports = { pool, setupDatabase };

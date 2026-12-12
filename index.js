const express = require('express');
const { pool, setupDatabase } = require('./database');

const app = express();
const port = Number(process.env.PORT || 3000);
app.use(express.json());

function inputError(message) {
    return Object.assign(new Error(message), { status: 400 });
}

function text(value, field) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 255) {
        throw inputError(field + ' must be between 1 and 255 characters.');
    }
    return value.trim();
}

function integer(value, field, minimum) {
    if (!Number.isInteger(value) || value < minimum || value > 2147483647) {
        throw inputError(field + ' must be a whole number of at least ' + minimum + '.');
    }
    return value;
}

function productValues(body = {}) {
    const { ProductName, Price, StockQuantity, SupplierID } = body;
    const name = text(ProductName, 'ProductName');
    if (typeof Price !== 'number' || !/^\d{1,8}(\.\d{1,2})?$/.test(String(Price))) {
        throw inputError('Price must be a non-negative number with up to two decimal places.');
    }
    return [name, Price, integer(StockQuantity, 'StockQuantity', 0), integer(SupplierID, 'SupplierID', 1)];
}

function supplierValues(body = {}) {
    return [text(body.SupplierName, 'SupplierName'), text(body.ContactNumber, 'ContactNumber')];
}

function saleDate(value) {
    if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) {
        throw inputError('SaleDate must be a date in YYYY-MM-DD format.');
    }
    const date = new Date(value + 'T00:00:00Z');
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw inputError('SaleDate must be a real calendar date.');
    }
    return value;
}

function respondToChange(res, result, name, action) {
    if (result.affectedRows === 0) {
        return res.status(404).json({ message: name + ' not found.' });
    }
    res.json({ message: name + ' ' + action + '.' });
}

app.param('id', (req, res, next, id) => {
    if (!/^[1-9]\d*$/.test(id)) {
        return next(inputError('ID must be a positive whole number.'));
    }
    req.id = integer(Number(id), 'ID', 1);
    next();
});

// Products
app.post('/products', async (req, res) => {
    const [result] = await pool.execute(
        'INSERT INTO Products (ProductName, Price, StockQuantity, SupplierID) VALUES (?, ?, ?, ?)',
        productValues(req.body)
    );
    res.status(201).json({ ProductID: result.insertId });
});

app.get('/products', async (req, res) => {
    const [products] = await pool.query('SELECT * FROM Products ORDER BY ProductID');
    res.json(products);
});

app.get('/products/:id', async (req, res) => {
    const [[product]] = await pool.execute('SELECT * FROM Products WHERE ProductID = ?', [req.id]);
    if (!product) {
        return res.status(404).json({ message: 'Product not found.' });
    }
    res.json(product);
});

app.put('/products/:id', async (req, res) => {
    const [result] = await pool.execute(
        'UPDATE Products SET ProductName = ?, Price = ?, StockQuantity = ?, SupplierID = ? WHERE ProductID = ?',
        [...productValues(req.body), req.id]
    );
    respondToChange(res, result, 'Product', 'updated');
});

app.delete('/products/:id', async (req, res) => {
    const [result] = await pool.execute('DELETE FROM Products WHERE ProductID = ?', [req.id]);
    respondToChange(res, result, 'Product', 'deleted');
});

// Suppliers
app.post('/suppliers', async (req, res) => {
    const [result] = await pool.execute(
        'INSERT INTO Suppliers (SupplierName, ContactNumber) VALUES (?, ?)',
        supplierValues(req.body)
    );
    res.status(201).json({ SupplierID: result.insertId });
});

app.get('/suppliers', async (req, res) => {
    const [suppliers] = await pool.query('SELECT * FROM Suppliers ORDER BY SupplierID');
    res.json(suppliers);
});

app.put('/suppliers/:id', async (req, res) => {
    const [result] = await pool.execute(
        'UPDATE Suppliers SET SupplierName = ?, ContactNumber = ? WHERE SupplierID = ?',
        [...supplierValues(req.body), req.id]
    );
    respondToChange(res, result, 'Supplier', 'updated');
});

app.delete('/suppliers/:id', async (req, res) => {
    const [result] = await pool.execute('DELETE FROM Suppliers WHERE SupplierID = ?', [req.id]);
    respondToChange(res, result, 'Supplier', 'deleted');
});

// Sales
app.post('/sales', async (req, res) => {
    const { ProductID, QuantitySold, SaleDate } = req.body || {};
    const values = [integer(ProductID, 'ProductID', 1), integer(QuantitySold, 'QuantitySold', 1), saleDate(SaleDate)];
    const [result] = await pool.execute(
        'INSERT INTO Sales (ProductID, QuantitySold, SaleDate) VALUES (?, ?, ?)',
        values
    );
    res.status(201).json({ SaleID: result.insertId });
});

app.get('/sales', async (req, res) => {
    const [sales] = await pool.query('SELECT * FROM Sales ORDER BY SaleID');
    res.json(sales);
});

app.get('/sales/product/:id', async (req, res) => {
    const [sales] = await pool.execute('SELECT * FROM Sales WHERE ProductID = ? ORDER BY SaleID', [req.id]);
    res.json(sales);
});

// Changes to the tables
app.post('/schema/products/category', async (req, res) => {
    await pool.query('ALTER TABLE Products ADD COLUMN Category VARCHAR(100)');
    res.json({ message: 'Category added.' });
});

app.delete('/schema/products/category', async (req, res) => {
    await pool.query('ALTER TABLE Products DROP COLUMN Category');
    res.json({ message: 'Category removed.' });
});

app.patch('/schema/suppliers/contact-number', async (req, res) => {
    await pool.query('ALTER TABLE Suppliers MODIFY COLUMN ContactNumber VARCHAR(15) NOT NULL');
    res.json({ message: 'ContactNumber changed to VARCHAR(15).' });
});

app.patch('/schema/products/name-required', async (req, res) => {
    await pool.query('ALTER TABLE Products MODIFY COLUMN ProductName VARCHAR(255) NOT NULL');
    res.json({ message: 'ProductName is now required in MySQL.' });
});

// The sample rows from the assignment
app.post('/sample-data', async (req, res) => {
    const connection = await pool.getConnection();
    let locked = false;

    try {
        const [[lock]] = await connection.query("SELECT GET_LOCK('retail_store.sample_data', 5) AS acquired");
        locked = lock.acquired === 1;
        if (!locked) {
            return res.status(503).json({ message: 'Sample data is being added. Try again shortly.' });
        }

        await connection.beginTransaction();
        let [[supplier]] = await connection.execute(
            'SELECT SupplierID FROM Suppliers WHERE SupplierName = ? AND ContactNumber = ? ORDER BY SupplierID LIMIT 1',
            ['FreshFoods', '01001234567']
        );
        if (!supplier) {
            const [result] = await connection.execute(
                'INSERT INTO Suppliers (SupplierName, ContactNumber) VALUES (?, ?)',
                ['FreshFoods', '01001234567']
            );
            supplier = { SupplierID: result.insertId };
        }

        let milkId;
        for (const [name, price, stock] of [['Milk', 15, 50], ['Bread', 10, 30], ['Eggs', 20, 40]]) {
            let [[product]] = await connection.execute(
                'SELECT ProductID FROM Products WHERE SupplierID = ? AND ProductName = ? ORDER BY ProductID LIMIT 1',
                [supplier.SupplierID, name]
            );
            if (!product) {
                const [result] = await connection.execute(
                    'INSERT INTO Products (ProductName, Price, StockQuantity, SupplierID) VALUES (?, ?, ?, ?)',
                    [name, price, stock, supplier.SupplierID]
                );
                product = { ProductID: result.insertId };
            }
            if (name === 'Milk') {
                milkId = product.ProductID;
            }
        }

        const sale = [milkId, 2, '2025-05-20'];
        await connection.execute(`
            INSERT INTO Sales (ProductID, QuantitySold, SaleDate)
            SELECT ?, ?, ? FROM DUAL
            WHERE NOT EXISTS (
                SELECT 1 FROM Sales WHERE ProductID = ? AND QuantitySold = ? AND SaleDate = ?
            )
        `, [...sale, ...sale]);
        await connection.commit();
        res.json({ message: 'Sample data is ready.' });
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        try {
            if (locked) {
                await connection.query("SELECT RELEASE_LOCK('retail_store.sample_data')");
            }
        } finally {
            connection.release();
        }
    }
});

app.patch('/sample-data/bread/price', async (req, res) => {
    const [result] = await pool.execute(`
        UPDATE Products SET Price = 25.00
        WHERE ProductName = 'Bread' AND SupplierID = (
            SELECT MIN(SupplierID) FROM Suppliers
            WHERE SupplierName = 'FreshFoods' AND ContactNumber = '01001234567'
        )
        ORDER BY ProductID LIMIT 1
    `);
    respondToChange(res, result, 'Bread', 'updated');
});

app.delete('/sample-data/eggs', async (req, res) => {
    const [result] = await pool.execute(`
        DELETE FROM Products
        WHERE ProductName = 'Eggs' AND SupplierID = (
            SELECT MIN(SupplierID) FROM Suppliers
            WHERE SupplierName = 'FreshFoods' AND ContactNumber = '01001234567'
        )
        ORDER BY ProductID LIMIT 1
    `);
    respondToChange(res, result, 'Eggs', 'deleted');
});

// Reports
app.get('/reports/quantity-sold', async (req, res) => {
    const [rows] = await pool.query(`
        SELECT p.ProductID, p.ProductName, COALESCE(SUM(s.QuantitySold), 0) AS TotalQuantitySold
        FROM Products p
        LEFT JOIN Sales s ON s.ProductID = p.ProductID
        GROUP BY p.ProductID, p.ProductName
        ORDER BY p.ProductID
    `);
    res.json(rows);
});

app.get('/reports/highest-stock', async (req, res) => {
    const [[product]] = await pool.query('SELECT * FROM Products ORDER BY StockQuantity DESC, ProductID LIMIT 1');
    res.json(product || null);
});

app.get('/reports/suppliers-starting-with-f', async (req, res) => {
    const [rows] = await pool.query("SELECT * FROM Suppliers WHERE SupplierName LIKE 'F%' ORDER BY SupplierID");
    res.json(rows);
});

app.get('/reports/never-sold', async (req, res) => {
    const [rows] = await pool.query(`
        SELECT p.* FROM Products p
        LEFT JOIN Sales s ON s.ProductID = p.ProductID
        WHERE s.SaleID IS NULL
        ORDER BY p.ProductID
    `);
    res.json(rows);
});

app.get('/reports/sales-details', async (req, res) => {
    const [rows] = await pool.query(`
        SELECT p.ProductName, s.QuantitySold, s.SaleDate
        FROM Sales s
        JOIN Products p ON p.ProductID = s.ProductID
        ORDER BY s.SaleID
    `);
    res.json(rows);
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Invalid JSON body.' });
    }
    if (error.status === 400) {
        return res.status(400).json({ message: error.message });
    }
    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
        return res.status(400).json({ message: 'The related supplier or product does not exist.' });
    }
    if (error.code === 'ER_ROW_IS_REFERENCED_2') {
        return res.status(409).json({ message: 'This row is still used by another table.' });
    }
    if (error.code === 'ER_DUP_FIELDNAME' || error.code === 'ER_CANT_DROP_FIELD_OR_KEY') {
        return res.status(409).json({ message: 'Category is already in the requested state.' });
    }
    if (error.code === 'ER_DATA_TOO_LONG' || error.code === 'WARN_DATA_TRUNCATED' || error.code === 'ER_INVALID_USE_OF_NULL') {
        return res.status(400).json({ message: 'The column cannot fit the supplied or existing data.' });
    }
    console.error(error.message);
    res.status(500).json({ message: 'The request failed.' });
});

setupDatabase()
    .then(() => app.listen(port, '127.0.0.1', () => {
        console.log('Server running on http://127.0.0.1:' + port);
    }))
    .catch(async error => {
        console.error('Could not set up the database:', error.message);
        await pool.end();
        process.exitCode = 1;
    });

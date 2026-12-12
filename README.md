# Assignment 4

## Parts 1 and 2. Database diagrams

Open `part-1-musicana-erd.png` for the Musicana diagram and `part-2-schema-mapping.png` for the User and Product mapping. In the mapping, I used the user's ID as the primary key and kept email unique. A separate phone table lets a user have more than one number.

## Part 3. Retail store API

Start MySQL, then open PowerShell in this folder. Use a MySQL account that can create the database and alter its tables. The default user is `root`, and the default MySQL port is `3306`.

```powershell
$env:DB_PASSWORD = 'your MySQL password'
npm.cmd install
npm.cmd start
```

The API runs at `http://127.0.0.1:3000`. It creates `retail_store` and its three tables on startup. To try the example, send `POST /sample-data` first. Milk starts with 50 in stock, and the example sale records two units sold. Sales are recorded separately from stock updates.

| Task | Requests |
| --- | --- |
| Products | `POST /products`, `GET /products`, `GET /products/:id`, `PUT /products/:id`, `DELETE /products/:id` |
| Suppliers | `POST /suppliers`, `GET /suppliers`, `PUT /suppliers/:id`, `DELETE /suppliers/:id` |
| Sales | `POST /sales`, `GET /sales`, `GET /sales/product/:id` |
| Add or remove Category | `POST /schema/products/category`, `DELETE /schema/products/category` |
| Change the phone column | `PATCH /schema/suppliers/contact-number` |
| Require a product name in MySQL | `PATCH /schema/products/name-required` |
| Sample supplier, products, and sale | `POST /sample-data` |
| Set Bread's price to 25.00 | `PATCH /sample-data/bread/price` |
| Delete Eggs | `DELETE /sample-data/eggs` |
| Total quantity sold per product | `GET /reports/quantity-sold` |
| Product with the highest stock | `GET /reports/highest-stock` |
| Suppliers whose names start with F | `GET /reports/suppliers-starting-with-f` |
| Products that have never been sold | `GET /reports/never-sold` |
| Sales with product names | `GET /reports/sales-details` |

For the create and update requests, send JSON with the fields shown below. Use the actual IDs returned by the API where needed.

```text
Supplier  {"SupplierName":"FreshFoods","ContactNumber":"01001234567"}
Product   {"ProductName":"Milk","Price":15,"StockQuantity":50,"SupplierID":1}
Sale      {"ProductID":1,"QuantitySold":2,"SaleDate":"2025-05-20"}
```

After the API creates the tables, run `store-manager.sql` in MySQL as an administrator. MySQL shows the generated password when the account is created. The script grants access, removes UPDATE, and grants DELETE on Sales.

## Bonus

`bonus.txt` contains the MySQL query for LeetCode 1581. The query keeps every visit without a matching transaction and counts those visits for each customer.

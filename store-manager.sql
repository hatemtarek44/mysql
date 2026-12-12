-- Run after the API has created the retail_store database.
CREATE USER IF NOT EXISTS 'store_manager'@'localhost' IDENTIFIED BY RANDOM PASSWORD;

GRANT SELECT, INSERT, UPDATE ON retail_store.* TO 'store_manager'@'localhost';
REVOKE UPDATE ON retail_store.* FROM 'store_manager'@'localhost';
GRANT DELETE ON retail_store.Sales TO 'store_manager'@'localhost';

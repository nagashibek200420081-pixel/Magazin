# Ubuntu/Debian үшін
sudo apt update
sudo apt install postgresql postgresql-contrib

# PostgreSQL қызметін бастау
sudo service postgresql start

# PostgreSQL кіру
sudo -u postgres psql

# Дерекқор жасау
CREATE DATABASE clothing_store;
CREATE USER store_admin WITH PASSWORD 'your_password';
GRANT ALL PRIVILEGES ON DATABASE clothing_store TO store_admin;
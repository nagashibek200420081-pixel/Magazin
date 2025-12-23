# Проект қалтасын жасау
mkdir clothing-store-system
cd clothing-store-system

# package.json файлын жасау (жоғарыдағы код)
# server.js файлын жасау

# Тәуелділіктерді орнату
npm install

# .env файлын жасау және баптау
nano .env

# Дерекқор схемасын жасау
psql -U store_admin -d clothing_store -f init_database.sql
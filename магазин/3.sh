# Дамыту режимінде
npm run dev

# Өндіріс режимінде
npm start

# PM2 арқылы (өндіріс үшін)
npm install -g pm2
pm2 start server.js --name clothing-store
pm2 save
pm2 startup
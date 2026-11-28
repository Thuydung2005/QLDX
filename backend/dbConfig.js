const sql = require('mssql');

// Cấu hình kết nối SQL Server
const config = {
  user: process.env.DB_USER || 'admin1',
  password: process.env.DB_PASSWORD || '123',
  server: process.env.DB_SERVER || 'localhost',
  database: process.env.DB_DATABASE || 'BTL_SaoNghe',
  options: {
    encrypt: false,
    enableArithAbort: true,
    useUTC: false, // Force local timezone (Vietnam)
  },
};


const poolPromise = new sql.ConnectionPool(config)
  .connect()
  .then(pool => {
    console.log('Kết nối SQL Server thành công!');
    return pool;
  })
  .catch(err => {
    console.error('Kết nối SQL Server thất bại!', err);
    throw err;
  });

module.exports = {
  sql,
  poolPromise,
};
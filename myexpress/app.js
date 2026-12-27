import express from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import logger from 'morgan';
import { fileURLToPath } from 'url';

import indexRouter from './routes/index.js';
import usersRouter from './routes/users.js';
import pricesRouter from './routes/prices.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/api/prices', pricesRouter);

app.use((error, req, res, next) => {
  if (req.path.startsWith('/api/')) {
    console.error(error);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : '伺服器發生錯誤'
    });
  }
  next(error);
});

export default app;

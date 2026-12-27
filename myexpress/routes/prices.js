import express from 'express';
import { database } from '../db/database.js';

export const items = [
  '週齡仔公牛(隻)',
  '乳公架仔牛',
  '肥育乳公牛',
  '肥育肉用母牛',
  '閹公牛'
];

const itemUnits = {
  '週齡仔公牛(隻)': '元 / 隻',
  '乳公架仔牛': '元 / 公斤',
  '肥育乳公牛': '元 / 公斤',
  '肥育肉用母牛': '元 / 公斤',
  '閹公牛': '元 / 公斤'
};

const router = express.Router();
const groups = {
  week: "strftime('%Y-%W', date)",
  month: "strftime('%Y-%m', date)",
  year: "strftime('%Y', date)"
};
const periodStart = {
  week: 'period',
  month: "period || '-01'",
  year: "period || '-01-01'"
};
const periodEnd = {
  week: "date(period, '+6 days')",
  month: "date(period || '-01', '+1 month', '-1 day')",
  year: "date(period || '-01-01', '+1 year', '-1 day')"
};
const historicalPeriod = {
  week: "strftime('%Y-%W', period)",
  month: 'period',
  year: 'period'
};

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function filtersFromQuery(query) {
  const { item, from, to } = query;

  if (item && !items.includes(item)) {
    return { error: '查詢品項無效' };
  }
  if (from && !validDate(from)) {
    return { error: '起始日期格式須為 YYYY-MM-DD' };
  }
  if (to && !validDate(to)) {
    return { error: '結束日期格式須為 YYYY-MM-DD' };
  }
  if (from && to && from > to) {
    return { error: '起始日期不可晚於結束日期' };
  }

  const clauses = [];
  const values = [];
  if (item) {
    clauses.push('item = ?');
    values.push(item);
  }
  if (from) {
    clauses.push('date >= ?');
    values.push(from);
  }
  if (to) {
    clauses.push('date <= ?');
    values.push(to);
  }

  return {
    where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '',
    values
  };
}

function historyFiltersFromQuery(query, group) {
  const clauses = ['frequency = ?', 'price IS NOT NULL'];
  const values = [group];

  if (query.item) {
    clauses.push('item = ?');
    values.push(query.item);
  }
  if (query.from) {
    clauses.push(`${periodEnd[group]} >= ?`);
    values.push(query.from);
  }
  if (query.to) {
    clauses.push(`${periodStart[group]} <= ?`);
    values.push(query.to);
  }

  return { where: `WHERE ${clauses.join(' AND ')}`, values };
}

function validateRecord(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return '請提供有效的資料內容';
  }
  if (!validDate(body.date)) {
    return '日期格式須為有效的 YYYY-MM-DD';
  }
  if (!items.includes(body.item)) {
    return '請選擇有效的品項';
  }
  if (typeof body.price !== 'number' || !Number.isFinite(body.price) || body.price < 0) {
    return '價格須為大於或等於 0 的數字';
  }
  if (body.note !== undefined && (typeof body.note !== 'string' || body.note.length > 500)) {
    return '備註須為 500 字以內的文字';
  }

  return null;
}

function recordValues(body) {
  return [body.date, body.item, body.price, (body.note || '').trim()];
}

router.get('/items', (req, res) => {
  res.json(items.map(name => ({ name, unit: itemUnits[name] })));
});

router.get('/records', (req, res) => {
  const group = req.query.group || 'week';
  if (!Object.prototype.hasOwnProperty.call(groups, group)) {
    return res.status(400).json({ error: '彙整方式須為 week、month 或 year' });
  }

  const filters = filtersFromQuery(req.query);
  if (filters.error) {
    return res.status(400).json({ error: filters.error });
  }
  const historyFilters = historyFiltersFromQuery(req.query, group);

  const records = database.prepare(`
    SELECT id, date, item, price, note, 'manual' AS source, NULL AS frequency, '' AS unit, '' AS source_url
    FROM prices
    ${filters.where}
    UNION ALL
    SELECT NULL AS id, period AS date, item, price, '' AS note, 'historical' AS source, frequency, unit, source_url
    FROM historical_prices
    ${historyFilters.where}
    ORDER BY date DESC, id DESC
  `).all(...filters.values, ...historyFilters.values);

  res.json(records.map(record => ({
    ...record,
    unit: record.unit || itemUnits[record.item]
  })));
});

router.get('/', (req, res) => {
  const group = req.query.group || 'week';
  if (!Object.prototype.hasOwnProperty.call(groups, group)) {
    return res.status(400).json({ error: '彙整方式須為 week、month 或 year' });
  }

  const filters = filtersFromQuery(req.query);
  if (filters.error) {
    return res.status(400).json({ error: filters.error });
  }
  const historyFilters = historyFiltersFromQuery(req.query, group);

  const period = groups[group];
  const records = database.prepare(`
    SELECT
      period,
      ROUND(AVG(price), 2) AS average_price,
      MIN(price) AS min_price,
      MAX(price) AS max_price,
      COUNT(*) AS record_count
    FROM (
      SELECT ${period} AS period, price
      FROM prices
      ${filters.where}
      UNION ALL
      SELECT ${historicalPeriod[group]} AS period, price
      FROM historical_prices
      ${historyFilters.where}
    )
    GROUP BY period
    ORDER BY period
  `).all(...filters.values, ...historyFilters.values);

  res.json(records);
});

router.post('/', (req, res) => {
  const error = validateRecord(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const result = database.prepare(`
    INSERT INTO prices (date, item, price, note)
    VALUES (?, ?, ?, ?)
  `).run(...recordValues(req.body));

  const record = database.prepare(`
    SELECT id, date, item, price, note
    FROM prices
    WHERE id = ?
  `).get(Number(result.lastInsertRowid));

  res.status(201).json({ ...record, unit: itemUnits[record.item] });
});

router.put('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: '資料編號無效' });
  }

  const error = validateRecord(req.body);
  if (error) {
    return res.status(400).json({ error });
  }

  const result = database.prepare(`
    UPDATE prices
    SET date = ?, item = ?, price = ?, note = ?
    WHERE id = ?
  `).run(...recordValues(req.body), id);

  if (result.changes === 0) {
    return res.status(404).json({ error: '找不到這筆價格資料' });
  }

  const record = database.prepare(`
    SELECT id, date, item, price, note
    FROM prices
    WHERE id = ?
  `).get(id);

  res.json({ ...record, unit: itemUnits[record.item] });
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return res.status(400).json({ error: '資料編號無效' });
  }

  const result = database.prepare('DELETE FROM prices WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: '找不到這筆價格資料' });
  }

  res.status(204).end();
});

export default router;

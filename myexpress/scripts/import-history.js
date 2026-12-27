import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { database } from '../db/database.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.join(__dirname, '..', 'data', 'bk', 'taiwan_beef_prices.sqlite3');
const itemByProductId = {
  calf: '週齡仔公牛(隻)',
  'young-dairy': '乳公架仔牛',
  'dairy-bull': '肥育乳公牛',
  'fattened-cow': '肥育肉用母牛',
  castrated: '閹公牛'
};

const source = new DatabaseSync(sourcePath, { readOnly: true });
const observations = source.prepare(`
  SELECT
    observation.frequency,
    observation.period,
    observation.product_id,
    product.official_name,
    observation.price,
    observation.raw_price,
    product.display_unit,
    observation.source_url,
    observation.fetched_at
  FROM price_observations AS observation
  JOIN products AS product ON product.product_id = observation.product_id
  ORDER BY observation.frequency, observation.period, observation.product_id
`).all();

const insert = database.prepare(`
  INSERT INTO historical_prices (
    frequency,
    period,
    source_product_id,
    item,
    official_name,
    price,
    raw_price,
    unit,
    source_url,
    fetched_at
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT (frequency, period, source_product_id) DO NOTHING
`);

let inserted = 0;
let skipped = 0;
let inTransaction = false;

try {
  database.exec('BEGIN IMMEDIATE');
  inTransaction = true;
  for (const observation of observations) {
    const item = itemByProductId[observation.product_id];
    if (!item) {
      throw new Error(`尚未設定歷史資料品項對應：${observation.product_id}`);
    }

    const result = insert.run(
      observation.frequency,
      observation.period,
      observation.product_id,
      item,
      observation.official_name,
      observation.price,
      observation.raw_price,
      observation.display_unit,
      observation.source_url,
      observation.fetched_at
    );
    inserted += result.changes;
    skipped += 1 - result.changes;
  }
  database.exec('COMMIT');
  inTransaction = false;
} catch (error) {
  if (inTransaction) {
    database.exec('ROLLBACK');
  }
  throw error;
} finally {
  source.close();
}

console.log(`來源資料：${observations.length} 筆`);
console.log(`新增歷史資料：${inserted} 筆`);
console.log(`已存在而略過：${skipped} 筆`);

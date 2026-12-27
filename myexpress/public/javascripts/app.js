const periodLabels = { week: '每週', month: '每月', year: '每年' };
const frequencyLabels = { week: '週', month: '月', year: '年' };
const currency = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('zh-TW', { year: 'numeric', month: 'long', day: 'numeric' });

const elements = {
  average: document.querySelector('#average-stat'),
  averageFoot: document.querySelector('#average-foot'),
  chart: document.querySelector('#price-chart'),
  chartEmpty: document.querySelector('#chart-empty'),
  chartSubtitle: document.querySelector('#chart-subtitle'),
  chartTitle: document.querySelector('#chart-title'),
  chartUnit: document.querySelector('#chart-unit'),
  count: document.querySelector('#count-stat'),
  countFoot: document.querySelector('#count-foot'),
  editorBadge: document.querySelector('#editor-badge'),
  editorTitle: document.querySelector('#editor-title'),
  filterForm: document.querySelector('#filter-form'),
  filterFrom: document.querySelector('#filter-from'),
  filterItem: document.querySelector('#filter-item'),
  filterTo: document.querySelector('#filter-to'),
  form: document.querySelector('#record-form'),
  formMessage: document.querySelector('#form-message'),
  high: document.querySelector('#high-stat'),
  highFoot: document.querySelector('#high-foot'),
  item: document.querySelector('#record-item'),
  note: document.querySelector('#record-note'),
  price: document.querySelector('#record-price'),
  recordCount: document.querySelector('#record-count'),
  recordDate: document.querySelector('#record-date'),
  recordUnit: document.querySelector('#record-unit'),
  recordsBody: document.querySelector('#records-body'),
  recordsEmpty: document.querySelector('#records-empty'),
  saveButton: document.querySelector('#save-button'),
  cancelEdit: document.querySelector('#cancel-edit'),
  today: document.querySelector('#today-label'),
  toast: document.querySelector('#toast')
};

let selectedGroup = 'week';
let records = [];
let summaryRows = [];
let editingId = null;
let toastTimer;

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function unitSuffix(unit) {
  return unit ? ` / ${unit.split('/').pop().trim()}` : '';
}

function updateRecordUnit() {
  const option = elements.item.selectedOptions[0];
  elements.recordUnit.textContent = `NT$${unitSuffix(option ? option.dataset.unit : '')}`;
}

function selectedUnit() {
  const option = elements.filterItem.selectedOptions[0];
  return option ? option.dataset.unit : '';
}

function formatPrice(value, unit = selectedUnit()) {
  return `NT$ ${currency.format(value)}${unitSuffix(unit)}`;
}

function queryString() {
  const params = new URLSearchParams();
  if (elements.filterItem.value) params.set('item', elements.filterItem.value);
  if (elements.filterFrom.value) params.set('from', elements.filterFrom.value);
  if (elements.filterTo.value) params.set('to', elements.filterTo.value);
  return params.toString();
}

async function request(url, options) {
  const response = await fetch(url, options);
  if (response.status === 204) return null;

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || '操作失敗，請稍後再試');
  }
  return result;
}

function showToast(message, isError = false) {
  window.clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.toggle('is-error', isError);
  elements.toast.classList.add('is-visible');
  toastTimer = window.setTimeout(() => elements.toast.classList.remove('is-visible'), 2800);
}

function setFormMessage(message) {
  elements.formMessage.textContent = message;
}

async function loadItems() {
  const items = await request('/api/prices/items');
  for (const item of items) {
    const filterOption = new Option(item.name, item.name);
    filterOption.dataset.unit = item.unit;
    elements.filterItem.add(filterOption);
    const recordOption = new Option(item.name, item.name);
    recordOption.dataset.unit = item.unit;
    elements.item.add(recordOption);
  }
  elements.filterItem.value = items[0].name;
  updateRecordUnit();
}

async function loadData() {
  const query = queryString();
  const suffix = query ? `?${query}` : '';
  const recordsParams = new URLSearchParams(query);
  recordsParams.set('group', selectedGroup);
  const [summary, filteredRecords] = await Promise.all([
    request(`/api/prices${suffix}${suffix ? '&' : '?'}group=${selectedGroup}`),
    request(`/api/prices/records?${recordsParams}`)
  ]);

  summaryRows = summary;
  records = filteredRecords;
  renderSummary(summary, records);
  renderRecords(records);
  drawChart(summary);
}

function renderSummary(summary, filteredRecords) {
  const recordCount = filteredRecords.length;
  const total = summary.reduce((sum, row) => sum + row.average_price * row.record_count, 0);
  const average = recordCount ? total / recordCount : null;
  const high = recordCount ? Math.max(...filteredRecords.map(record => record.price)) : null;
  const highRecord = high === null ? null : filteredRecords.find(record => record.price === high);

  elements.average.textContent = average === null ? '—' : formatPrice(average);
  elements.averageFoot.textContent = `依 ${periodLabels[selectedGroup]}區間內 ${recordCount} 筆紀錄計算`;
  elements.high.textContent = high === null ? '—' : formatPrice(high, highRecord.unit);
  elements.highFoot.textContent = highRecord ? `${highRecord.item} · ${highRecord.date}` : '尚無資料';
  elements.count.replaceChildren(document.createTextNode(`${recordCount} `));
  const unit = document.createElement('span');
  unit.className = 'stat-unit';
  unit.textContent = '筆';
  elements.count.append(unit);
  elements.countFoot.textContent = `${summary.length} 個${periodLabels[selectedGroup]}區間`;
  elements.recordCount.textContent = recordCount;
  elements.chartTitle.textContent = `${periodLabels[selectedGroup]}平均價格`;
  elements.chartSubtitle.textContent = `平均成交價格走勢 · ${recordCount} 筆紀錄`;
  elements.chartUnit.textContent = `新台幣 · ${selectedUnit()}`;
}

function renderRecords(rows) {
  elements.recordsBody.replaceChildren();
  elements.recordsEmpty.hidden = rows.length !== 0;

  for (const record of rows) {
    const row = document.createElement('tr');
    const date = document.createElement('td');
    date.textContent = record.date;
    const item = document.createElement('td');
    const tag = document.createElement('span');
    tag.className = 'item-tag';
    tag.textContent = record.item;
    item.append(tag);
    const price = document.createElement('td');
    price.className = 'numeric';
    price.textContent = formatPrice(record.price, record.unit);
    const note = document.createElement('td');
    note.className = 'note-cell';
    note.textContent = record.source === 'historical'
      ? `官方${frequencyLabels[record.frequency]}資料`
      : record.note || '—';
    note.title = record.source === 'historical' ? record.source_url : record.note || '';
    const actions = document.createElement('td');
    const actionGroup = document.createElement('div');
    actionGroup.className = 'row-actions';
    if (record.source === 'manual') {
      actionGroup.append(
        createActionButton('編輯', 'edit', record.id),
        createActionButton('刪除', 'delete', record.id, true)
      );
    } else {
      actionGroup.textContent = '唯讀';
      actionGroup.classList.add('read-only');
    }
    actions.append(actionGroup);
    row.append(date, item, price, note, actions);
    elements.recordsBody.append(row);
  }
}

function createActionButton(label, action, id, isDelete = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `row-action${isDelete ? ' delete' : ''}`;
  button.dataset.action = action;
  button.dataset.id = id;
  button.textContent = label;
  return button;
}

function drawChart(data) {
  const canvas = elements.chart;
  const context = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.scale(ratio, ratio);
  context.clearRect(0, 0, width, height);
  elements.chartEmpty.hidden = data.length !== 0;
  if (!data.length) return;

  const padding = { top: 12, right: 12, bottom: 31, left: 60 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const max = Math.max(...data.map(row => row.average_price));
  const min = Math.min(...data.map(row => row.average_price));
  const spread = max - min;
  const lower = Math.max(0, min - (spread || max * .12 || 1) * .18);
  const upper = max + (spread || max * .12 || 1) * .2;
  const ticks = 4;

  context.font = '10px "DM Sans", "Noto Sans TC", sans-serif';
  context.textBaseline = 'middle';
  context.strokeStyle = '#edf0eb';
  context.fillStyle = '#92998f';
  context.lineWidth = 1;

  for (let index = 0; index <= ticks; index += 1) {
    const y = padding.top + chartHeight * index / ticks;
    const value = upper - (upper - lower) * index / ticks;
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.textAlign = 'right';
    context.fillText(currency.format(value), padding.left - 10, y);
  }

  const slotWidth = chartWidth / data.length;
  const barWidth = Math.min(34, slotWidth * .48);
  const points = data.map((row, index) => {
    const x = padding.left + slotWidth * (index + .5);
    const y = padding.top + chartHeight * (upper - row.average_price) / (upper - lower);
    const baseline = padding.top + chartHeight;
    const label = row.period;
    const labelStep = Math.max(1, Math.ceil(data.length / 8));
    if (index % labelStep === 0 || index === data.length - 1) {
      context.fillStyle = '#90988f';
      context.textAlign = 'center';
      context.fillText(label, x, height - 13);
    }
    context.fillStyle = '#dce8dc';
    context.beginPath();
    context.roundRect(x - barWidth / 2, y, barWidth, Math.max(2, baseline - y), [4, 4, 0, 0]);
    context.fill();
    context.fillStyle = '#315d42';
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
    return { x, y };
  });

  if (points.length > 1) {
    context.beginPath();
    context.strokeStyle = '#315d42';
    context.lineWidth = 2;
    points.forEach((point, index) => {
      if (index === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    });
    context.stroke();
    points.forEach(point => {
      context.beginPath();
      context.fillStyle = '#315d42';
      context.arc(point.x, point.y, 3, 0, Math.PI * 2);
      context.fill();
    });
  }
}

function resetForm() {
  editingId = null;
  elements.form.reset();
  elements.recordDate.value = localDateValue();
  updateRecordUnit();
  elements.editorTitle.textContent = '新增價格';
  elements.editorBadge.textContent = 'NEW';
  elements.saveButton.innerHTML = '儲存紀錄 <span aria-hidden="true">→</span>';
  elements.cancelEdit.hidden = true;
  setFormMessage('');
}

function startEditing(record) {
  editingId = record.id;
  elements.recordDate.value = record.date;
  elements.item.value = record.item;
  updateRecordUnit();
  elements.price.value = record.price;
  elements.note.value = record.note;
  elements.editorTitle.textContent = '編輯價格';
  elements.editorBadge.textContent = 'EDIT';
  elements.saveButton.innerHTML = '儲存修改 <span aria-hidden="true">→</span>';
  elements.cancelEdit.hidden = false;
  setFormMessage('');
  elements.form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

elements.filterForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (elements.filterFrom.value && elements.filterTo.value && elements.filterFrom.value > elements.filterTo.value) {
    showToast('開始日期不可晚於結束日期', true);
    return;
  }
  try {
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  }
});

document.querySelector('.period-switch').addEventListener('click', async event => {
  const button = event.target.closest('[data-group]');
  if (!button) return;
  selectedGroup = button.dataset.group;
  document.querySelectorAll('.period-button').forEach(option => {
    const active = option === button;
    option.classList.toggle('is-active', active);
    option.setAttribute('aria-pressed', String(active));
  });
  try {
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  }
});

elements.form.addEventListener('submit', async event => {
  event.preventDefault();
  setFormMessage('');
  const record = {
    date: elements.recordDate.value,
    item: elements.item.value,
    price: Number(elements.price.value),
    note: elements.note.value.trim()
  };
  const wasEditing = editingId !== null;

  elements.saveButton.disabled = true;
  try {
    await request(editingId ? `/api/prices/${editingId}` : '/api/prices', {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record)
    });
    resetForm();
    await loadData();
    showToast(wasEditing ? '價格資料已更新' : '價格資料已新增');
  } catch (error) {
    setFormMessage(error.message);
  } finally {
    elements.saveButton.disabled = false;
  }
});

elements.recordsBody.addEventListener('click', async event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const record = records.find(row => row.id === Number(button.dataset.id));
  if (!record) return;

  if (button.dataset.action === 'edit') {
    startEditing(record);
    return;
  }

  if (!window.confirm(`確定要刪除 ${record.date} 的「${record.item}」價格紀錄嗎？`)) return;
  try {
    await request(`/api/prices/${record.id}`, { method: 'DELETE' });
    await loadData();
    showToast('價格資料已刪除');
  } catch (error) {
    showToast(error.message, true);
  }
});

elements.cancelEdit.addEventListener('click', resetForm);
elements.item.addEventListener('change', updateRecordUnit);
window.addEventListener('resize', () => {
  drawChart(summaryRows);
});

async function initialize() {
  elements.today.textContent = dateFormat.format(new Date());
  elements.recordDate.value = localDateValue();
  try {
    await loadItems();
    await loadData();
  } catch (error) {
    showToast(error.message, true);
  }
}

initialize();

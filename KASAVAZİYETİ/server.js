const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const initSqlJs = require('sql.js');
const { chromium } = require('playwright');

const scrypt = promisify(crypto.scrypt);
const app = express();
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || '0.0.0.0';
let reportPdfBrowserPromise = null;

async function getReportPdfBrowser() {
  if (!reportPdfBrowserPromise) {
    reportPdfBrowserPromise = chromium.launch({ channel: 'msedge', headless: true })
      .catch((error) => {
        reportPdfBrowserPromise = null;
        throw error;
      });
  }
  return reportPdfBrowserPromise;
}

const databasePath = path.join(__dirname, 'data', 'kasa-vaziyeti.sqlite');
const SESSION_COOKIE = 'kasa_session';
const SESSION_HOURS = 12;
const GET_REQUEST_URL = 'https://api.btcturk.com/api/v2/ticker';
const GET_REQUEST_FIELDS = [
  'bulunduguSubeDepoVmDurumAdi',
  'islemTarihi',
  'kupurKodu',
  'islemReferansi',
  'kapIslenmisId',
  'subeDepoVmDurumAdi',
  'katilimciAdi',
  'kapNo',
  'paketSayisi',
  'kapSayimDurumKodu',
  'kapTuru',
];
const EXCEL_IMPORT_DATASETS = [
  { key: 'yedek-depo', title: 'Yedek Depo', fileName: 'yedek depo.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'teslimat-duzensizlikleri', title: 'Teslimat Düzensizlikleri', fileName: 'teslimat düzensizlikleri.xlsx', recordDateMode: 'today', duplicateRule: 'business-date', businessDateHeaders: ['İşlem Tarihi', 'islemTarihi'] },
  { key: 'tediye-kap-analizi', title: 'Tediye Kap Analizi', fileName: 'tediye kap analizi.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'tahsilat-kap-analizi', title: 'Tahsilat Kap Analizi', fileName: 'tahsilat kap analizi.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'tahsil-tediye', title: 'Tahsil Tediye', fileName: 'tahsil tediye.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'mony-mutabakat', title: 'MONY Mutabakat', fileName: 'mony mutabakat.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'madeni-verileri', title: 'Madeni Verileri', fileName: 'madeni verileri.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'imha', title: 'İmha', fileName: 'imha.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'grup-hareketleri', title: 'Grup Hareketleri', fileName: 'grup hareketleri.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
  { key: 'bis-kap-vardiya-analizi', title: 'BİS Kap Vardiya Analizi', fileName: 'bis kap vardiya analizi.xlsx', recordDateMode: 'manual', duplicateRule: 'record-date' },
];
const deliveryIrregularitiesDataset = EXCEL_IMPORT_DATASETS.find((item) => item.key === 'teslimat-duzensizlikleri');
const OBIM_FARK_TUTANAK_HEADERS = [
  'TARİH', 'TESLİM EDİLEN BİRİM', 'TESLİM EDEN BANKA', 'SAYIM YAPILAN KUPÜR', 'CİNSİ',
  'FAZLA', 'NOKSAN', 'SAHTE', 'KABARİT', 'TOPLAM FARK', 'TESPİT EDİLEN KUPÜR',
  'DESTE FAZLA', 'DESTE NOKSAN', 'GRUP NO', 'ŞUBEYE TESLİM TARİHİ', 'MAKİNE NO', 'SİSTEM ODASI', 'YERİNE AÇIKLAMASI', 'DESTE FAZLA AÇIKLAMASI',
  'ÇALIŞAN1', 'ÇALIŞAN2', 'ÇALIŞAN3', 'TESPİT SAATİ', 'UNVAN', 'ÇALIŞMA DURUMU',
];

function normalizeExcelHeader(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function validDateParts(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseExcelBusinessDate(value) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 2958465) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10);
  }
  const text = String(value ?? '').trim();
  const isoMatch = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:\b|T|$)/);
  if (isoMatch) return validDateParts(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  const shortDateMatch = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2})(?:\b|T|$)/);
  if (shortDateMatch) {
    const first = Number(shortDateMatch[1]);
    const second = Number(shortDateMatch[2]);
    const year = Number(shortDateMatch[3]);
    const month = first > 12 ? second : first;
    const day = first > 12 ? first : second;
    return validDateParts(year >= 70 ? 1900 + year : 2000 + year, month, day);
  }
  const localMatch = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\b|T|$)/);
  if (localMatch) return validDateParts(Number(localMatch[3]), Number(localMatch[2]), Number(localMatch[1]));
  if (/^\d{1,6}(?:[.,]\d+)?$/.test(text)) {
    const serial = Number(text.replace(',', '.'));
    if (Number.isFinite(serial) && serial >= 1 && serial <= 2958465) {
      return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000).toISOString().slice(0, 10);
    }
  }
  return '';
}

function normalizeMovementGroupValue(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
}

function createMovementGroupKey(businessDate, values, headers) {
  return JSON.stringify([
    businessDate,
    ...headers.map((header) => normalizeMovementGroupValue(values[header])),
  ]);
}

function addMovementGroupYear(groupNumber, groupYear) {
  const value = String(groupNumber ?? '').trim();
  return value && !/^\d{4}\//.test(value) ? `${groupYear}/${value}` : value;
}

function findImportedMovementGroup(db, groupKey) {
  const groupingColumnNames = [
    'TARIH',
    'KAYNAK_LOKASYON_TUR',
    'KAYNAK_LOKASYON_BAGLI_BIRIM',
    'HEDEF_LOKASYON',
    'HEDEF_LOKASYON_TUR',
    'HEDEF_LOKASYON_BAGLI_BIRIM',
  ];
  const record = getOne(db, `SELECT headers_json AS headersJson
    FROM excel_import_records
    WHERE dataset_key = ?
    ORDER BY id DESC
    LIMIT 1`, ['grup-hareketleri']);
  if (!record) return { status: 404, error: 'Grup hareketi verisi bulunamadı.' };
  const sourceHeaders = JSON.parse(record.headersJson);
  const groupingHeaders = groupingColumnNames.map((name) =>
    sourceHeaders.find((header) => normalizeExcelHeader(header) === normalizeExcelHeader(name)));
  if (groupingHeaders.some((header) => !header)) {
    return { status: 409, error: 'Grup hareketi verisinde eşleştirme sütunları eksik.' };
  }
  const [businessDateHeader, ...locationHeaders] = groupingHeaders;
  const importedRows = getAll(db, `SELECT r.row_json AS rowJson
    FROM excel_import_rows r
    JOIN excel_import_records i ON i.id = r.record_id
    WHERE i.dataset_key = ?`, ['grup-hareketleri']);
  for (const { rowJson } of importedRows) {
    const values = JSON.parse(rowJson);
    const businessDate = parseExcelBusinessDate(values[businessDateHeader]);
    if (businessDate && createMovementGroupKey(businessDate, values, locationHeaders) === groupKey) {
      return {
        businessDate,
        groupYear: businessDate.slice(0, 4),
        routeValues: locationHeaders.map((header) => normalizeMovementGroupValue(values[header])),
      };
    }
  }
  return { status: 404, error: 'Bu grup hareketi artık mevcut değil. Listeyi yenileyin.' };
}

function getMovementGroupCounterparty(group) {
  const [sourceType, sourceUnit, , targetType, targetUnit] = group.routeValues;
  const localUnit = normalizeMovementGroupValue('01400-ANKARA');
  const sourceIsLocal = sourceUnit === localUnit;
  const targetIsLocal = targetUnit === localUnit;
  if (sourceIsLocal === targetIsLocal) return null;
  return {
    direction: targetIsLocal ? 'incoming' : 'outgoing',
    partnerUnit: targetIsLocal ? sourceUnit : targetUnit,
    partnerType: targetIsLocal ? sourceType : targetType,
  };
}

function areReciprocalMovementGroups(left, right) {
  if (left.businessDate !== right.businessDate) return false;
  const leftCounterparty = getMovementGroupCounterparty(left);
  const rightCounterparty = getMovementGroupCounterparty(right);
  return Boolean(leftCounterparty && rightCounterparty &&
    leftCounterparty.direction !== rightCounterparty.direction &&
    leftCounterparty.partnerUnit === rightCounterparty.partnerUnit &&
    leftCounterparty.partnerType === rightCounterparty.partnerType);
}

function parseExcelAmount(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  let text = String(value ?? '').trim().replace(/\u2212/g, '-').replace(/[^\d,.-]/g, '');
  if (!text) return NaN;
  const commaIndex = text.lastIndexOf(',');
  const dotIndex = text.lastIndexOf('.');
  if (commaIndex >= 0 && dotIndex >= 0) {
    text = commaIndex > dotIndex
      ? text.replace(/\./g, '').replace(',', '.')
      : text.replace(/,/g, '');
  } else if (commaIndex >= 0) {
    text = text.replace(',', '.');
  } else if ((text.match(/\./g) || []).length > 1 || /^-?\d{1,3}(?:\.\d{3})+$/.test(text)) {
    text = text.replace(/\./g, '');
  }
  const amount = Number(text);
  return Number.isFinite(amount) ? amount : NaN;
}

function currentIstanbulDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

const roles = [
  { id: 'admin', name: 'Yönetici', description: 'Kullanıcıları, rolleri ve yönetim ekranını yönetir.' },
  { id: 'mudur', name: 'Müdür', description: 'Şube yönetimi.' },
  { id: 'mudur_yardimcisi', name: 'Müdür Yardımcısı', description: 'Şube yönetimine yardımcı olur.' },
  { id: 'basveznedar', name: 'Başveznedar', description: 'Vezne ekibini ve kasa süreçlerini koordine eder.' },
  { id: 'basveznedar_yardimcisi', name: 'Başveznedar Yardımcısı', description: 'Başveznedara yardımcı olur.' },
  { id: 'kidemli_veznedar', name: 'Kıdemli Veznedar', description: 'Vezne işlemlerini deneyimi doğrultusunda yürütür ve ekip çalışmalarına destek olur.' },
  { id: 'veznedar', name: 'Veznedar', description: 'Vezne işlemlerini yürütür.' },
  { id: 'veznedar_yardimcisi', name: 'Veznedar Yardımcısı', description: 'Vezne işlemlerinde veznedara destek olur.' },
  { id: 'banknot_deposu_gorevlisi', name: 'Banknot Deposu Görevlisi', description: 'Banknot deposu işlemlerini yürütür.' },
  { id: 'vezne_buro', name: 'Vezne Büro', description: 'Vezne büro süreçlerini yürütür.' },
];
const roleIds = new Set(roles.map((role) => role.id));
const roleCheckSql = roles.map((role) => `'${role.id}'`).join(',');
const loginAttempts = new Map();
let bootstrapInProgress = false;

fs.mkdirSync(path.dirname(databasePath), { recursive: true });

const databaseReady = initSqlJs().then(async (SQL) => {
  const db = fs.existsSync(databasePath)
    ? new SQL.Database(fs.readFileSync(databasePath))
    : new SQL.Database();
  db.run('PRAGMA foreign_keys = ON');
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    personnel_no TEXT,
    gender TEXT NOT NULL DEFAULT '',
    signature_authority TEXT NOT NULL DEFAULT '',
    k_sicil TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (${roleCheckSql})),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  migrateUsers(db);
  db.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_personnel_no ON users(personnel_no) WHERE personnel_no IS NOT NULL AND personnel_no <> ''");
  db.run(`CREATE TABLE IF NOT EXISTS user_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    token_hash TEXT NOT NULL UNIQUE,
    login_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    logout_at TEXT,
    expires_at TEXT NOT NULL
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_sessions_user_login ON user_sessions(user_id, login_at DESC)');
  db.run(`CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id),
    username TEXT NOT NULL,
    event TEXT NOT NULL,
    occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    details TEXT
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_audit_occurred ON audit_log(occurred_at DESC)');
  db.run(`CREATE TABLE IF NOT EXISTS home_slides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL CHECK (kind IN ('announcement','event')),
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    display_date TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_home_slides_active_kind ON home_slides(active, kind, id DESC)');
  db.run(`CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER REFERENCES menu_items(id) ON DELETE CASCADE,
    level INTEGER NOT NULL CHECK (level IN (1,2,3)),
    title TEXT NOT NULL,
    group_label TEXT NOT NULL DEFAULT 'Ana Menü',
    page_path TEXT NOT NULL DEFAULT '',
    guide_summary TEXT NOT NULL DEFAULT '',
    guide_actions TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const menuColumns = getAll(db, 'PRAGMA table_info(menu_items)').map((column) => column.name);
  if (!menuColumns.includes('group_label')) db.run("ALTER TABLE menu_items ADD COLUMN group_label TEXT NOT NULL DEFAULT 'Ana Menü'");
  if (!menuColumns.includes('guide_summary')) db.run("ALTER TABLE menu_items ADD COLUMN guide_summary TEXT NOT NULL DEFAULT ''");
  if (!menuColumns.includes('guide_actions')) db.run("ALTER TABLE menu_items ADD COLUMN guide_actions TEXT NOT NULL DEFAULT ''");
  db.run(`CREATE TABLE IF NOT EXISTS menu_item_roles (
    menu_item_id INTEGER NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL,
    PRIMARY KEY (menu_item_id, role_id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS tl_report_records (
    report_type TEXT NOT NULL CHECK (report_type IN ('giris', 'cikis')),
    report_date TEXT NOT NULL,
    data_json TEXT NOT NULL,
    settings_json TEXT NOT NULL DEFAULT '{}',
    owner_user_id INTEGER NOT NULL REFERENCES users(id),
    owner_username TEXT NOT NULL,
    owner_display_name TEXT NOT NULL,
    saved_at TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (report_type, report_date)
  )`);
  const tlReportColumns = getAll(db, 'PRAGMA table_info(tl_report_records)').map((column) => column.name);
  if (!tlReportColumns.includes('version')) {
    db.run('ALTER TABLE tl_report_records ADD COLUMN version INTEGER NOT NULL DEFAULT 1');
  }
  for (const [index, page] of [
    { title: 'TL Giriş Raporu', path: '/tl-giris-raporu' },
    { title: 'TL Çıkış Raporu', path: '/tl-cikis-raporu' },
  ].entries()) {
    if (getOne(db, 'SELECT id FROM menu_items WHERE page_path = ?', [page.path])) continue;
    const menuItemId = run(db, `INSERT INTO menu_items
      (level, title, group_label, page_path, sort_order, active)
      VALUES (1, ?, 'RAPORLAR', ?, ?, 1)`, [page.title, page.path, index + 1]);
    roles.forEach((role) => {
      db.run('INSERT INTO menu_item_roles (menu_item_id, role_id) VALUES (?, ?)', [menuItemId, role.id]);
    });
  }
  db.run('CREATE INDEX IF NOT EXISTS idx_menu_items_parent ON menu_items(parent_id, sort_order)');
  db.run(`CREATE TABLE IF NOT EXISTS personnel_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    birim TEXT NOT NULL DEFAULT '', mudurluk TEXT NOT NULL DEFAULT '', servis TEXT NOT NULL DEFAULT '', unvan TEXT NOT NULL DEFAULT '', pozisyon TEXT NOT NULL DEFAULT '',
    k_sicil TEXT NOT NULL DEFAULT '', sube_kodu TEXT NOT NULL DEFAULT '', sicil TEXT NOT NULL DEFAULT '', ad TEXT NOT NULL, soyad TEXT NOT NULL,
    imza_yetkisi TEXT NOT NULL DEFAULT '', tcmb_eposta TEXT NOT NULL DEFAULT '', adres TEXT NOT NULL DEFAULT '', kan_grubu TEXT NOT NULL DEFAULT '',
    kimlik_no TEXT NOT NULL DEFAULT '', cep_tel TEXT NOT NULL DEFAULT '', dahili_tel TEXT NOT NULL DEFAULT '', harici_tel TEXT NOT NULL DEFAULT '',
    cinsiyet TEXT NOT NULL DEFAULT '', medeni_durumu TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const personnelColumns = getAll(db, 'PRAGMA table_info(personnel_records)').map((column) => column.name);
  for (const [column, definition] of [['pozisyon', "TEXT NOT NULL DEFAULT ''"], ['dahili_tel', "TEXT NOT NULL DEFAULT ''"], ['harici_tel', "TEXT NOT NULL DEFAULT ''"], ['cinsiyet', "TEXT NOT NULL DEFAULT ''"], ['medeni_durumu', "TEXT NOT NULL DEFAULT ''"]]) {
    if (!personnelColumns.includes(column)) db.run(`ALTER TABLE personnel_records ADD COLUMN ${column} ${definition}`);
  }
  db.run("UPDATE personnel_records SET pozisyon = unvan WHERE pozisyon = '' AND unvan <> ''");
  db.run("CREATE UNIQUE INDEX IF NOT EXISTS idx_personnel_records_sicil ON personnel_records(sicil) WHERE sicil <> ''");
  db.run(`CREATE TABLE IF NOT EXISTS banknote_depots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL COLLATE NOCASE UNIQUE,
    name TEXT NOT NULL,
    address TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS banknote_depot_limits (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    depot_id INTEGER NOT NULL REFERENCES banknote_depots(id) ON DELETE CASCADE,
    limit_amount REAL NOT NULL CHECK (limit_amount > 0),
    max_over_limit_percent REAL NOT NULL DEFAULT 25 CHECK (max_over_limit_percent >= 0 AND max_over_limit_percent <= 25),
    effective_from TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (depot_id, effective_from)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_banknote_depot_limits_effective ON banknote_depot_limits(depot_id, effective_from DESC)');
  db.run(`CREATE TABLE IF NOT EXISTS banknote_depot_personnel (
    depot_id INTEGER NOT NULL REFERENCES banknote_depots(id) ON DELETE CASCADE,
    personnel_id INTEGER NOT NULL REFERENCES personnel_records(id) ON DELETE CASCADE,
    role_title TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (depot_id, personnel_id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS banknote_depot_assets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    depot_id INTEGER NOT NULL REFERENCES banknote_depots(id) ON DELETE CASCADE,
    asset_tag TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    serial_no TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_banknote_depot_assets_depot ON banknote_depot_assets(depot_id, active, name COLLATE NOCASE)');
  db.run(`CREATE TABLE IF NOT EXISTS banknote_daily_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    depot_id INTEGER NOT NULL REFERENCES banknote_depots(id) ON DELETE CASCADE,
    report_date TEXT NOT NULL,
    source_row INTEGER NOT NULL DEFAULT 0,
    daily_tediye REAL NOT NULL DEFAULT 0,
    daily_tahsilat REAL NOT NULL DEFAULT 0,
    inbound_group REAL,
    outbound_group REAL,
    clean_opening REAL,
    clean_paid REAL,
    clean_closing REAL,
    dirty_received REAL,
    dirty_paid REAL,
    dirty_closing REAL,
    total_stock REAL,
    depot_limit_amount REAL,
    remaining_limit REAL,
    source_file TEXT NOT NULL,
    source_sheet TEXT NOT NULL,
    imported_by INTEGER REFERENCES users(id),
    imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const banknoteDailySchema = getOne(db, "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'banknote_daily_records'");
  if (/UNIQUE\s*\(\s*depot_id\s*,\s*report_date\s*\)/i.test(banknoteDailySchema?.sql || '')) {
    db.run('BEGIN IMMEDIATE');
    try {
      db.run(`CREATE TABLE banknote_daily_records_migration (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        depot_id INTEGER NOT NULL REFERENCES banknote_depots(id) ON DELETE CASCADE,
        report_date TEXT NOT NULL,
        source_row INTEGER NOT NULL DEFAULT 0,
        daily_tediye REAL NOT NULL DEFAULT 0,
        daily_tahsilat REAL NOT NULL DEFAULT 0,
        inbound_group REAL,
        outbound_group REAL,
        clean_opening REAL,
        clean_paid REAL,
        clean_closing REAL,
        dirty_received REAL,
        dirty_paid REAL,
        dirty_closing REAL,
        total_stock REAL,
        depot_limit_amount REAL,
        remaining_limit REAL,
        source_file TEXT NOT NULL,
        source_sheet TEXT NOT NULL,
        imported_by INTEGER REFERENCES users(id),
        imported_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      db.run(`INSERT INTO banknote_daily_records_migration (
        id, depot_id, report_date, source_row, daily_tediye, daily_tahsilat, inbound_group,
        outbound_group, clean_opening, clean_paid, clean_closing, dirty_received, dirty_paid,
        dirty_closing, total_stock, depot_limit_amount, remaining_limit, source_file, source_sheet,
        imported_by, imported_at
      ) SELECT id, depot_id, report_date, 0, daily_tediye, daily_tahsilat, inbound_group,
        outbound_group, clean_opening, clean_paid, clean_closing, dirty_received, dirty_paid,
        dirty_closing, total_stock, depot_limit_amount, remaining_limit, source_file, source_sheet,
        imported_by, imported_at FROM banknote_daily_records`);
      db.run('DROP TABLE banknote_daily_records');
      db.run('ALTER TABLE banknote_daily_records_migration RENAME TO banknote_daily_records');
      db.run('COMMIT');
    } catch (error) {
      try { db.run('ROLLBACK'); } catch (rollbackError) { console.error('Banknot günlük kayıt şeması geri alınamadı:', rollbackError); }
      throw error;
    }
  } else {
    const banknoteDailyColumns = getAll(db, 'PRAGMA table_info(banknote_daily_records)').map((column) => column.name);
    if (!banknoteDailyColumns.includes('source_row')) {
      db.run('ALTER TABLE banknote_daily_records ADD COLUMN source_row INTEGER NOT NULL DEFAULT 0');
    }
  }
  db.run('CREATE INDEX IF NOT EXISTS idx_banknote_daily_depot_date ON banknote_daily_records(depot_id, report_date)');
  let corumDepot = getOne(db, "SELECT id FROM banknote_depots WHERE code = 'corum'");
  if (!corumDepot) {
    const depotId = run(db, `INSERT INTO banknote_depots (code, name)
      VALUES ('corum', 'Çorum Banknot Deposu')`);
    run(db, `INSERT INTO banknote_depot_limits
      (depot_id, limit_amount, max_over_limit_percent, effective_from)
      VALUES (?, 2000000000, 25, '2025-01-01')`, [depotId]);
    corumDepot = { id: depotId };
  }
  db.run(`CREATE TABLE IF NOT EXISTS tediye_banks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE,
    base_name TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const tediyeBankColumns = db.exec("PRAGMA table_info(tediye_banks)")?.[0]?.values.map((row) => row[1]) || [];
  if (!tediyeBankColumns.includes('base_name')) {
    db.run("ALTER TABLE tediye_banks ADD COLUMN base_name TEXT NOT NULL DEFAULT ''");
  }
  db.run("UPDATE tediye_banks SET base_name = name WHERE base_name = ''");
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_tediye_banks_name ON tediye_banks(name COLLATE NOCASE)');
  db.run(`CREATE TABLE IF NOT EXISTS tahsilat_firms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS tahsilat_time_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    firm_id INTEGER NOT NULL REFERENCES tahsilat_firms(id),
    record_date TEXT NOT NULL,
    entry_time TEXT,
    exit_time TEXT,
    note TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    updated_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(firm_id, record_date)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_tahsilat_time_date ON tahsilat_time_records(record_date DESC, firm_id)');
  const defaultTahsilatFirms = [
    'AKBANK T.A.Ş.',
    'BANTAŞ GÜVENLİK HİZMETLERİ A.Ş.',
    'DESMER GÜVENLİK HİZMETLERİ A.Ş.',
    'PTT PAL GÜVENLİK A.Ş.',
    'T. GARANTİ BANKASI A.Ş.',
    'T. HALK BANKASI A.Ş.',
    'T. İŞ BANKASI A.Ş.',
    'T. VAKIFLAR BANKASI T.A.O.',
    'LOOMİS GÜVENLİK HİZMETLERİ A.Ş.',
    'T.C. ZİRAAT BANKASI A.Ş.',
    'T.C. ZİRAAT BANKASI A.Ş. BAŞKENT MONY DEPOSU',
  ];
  for (const [index, name] of defaultTahsilatFirms.entries()) {
    db.run('INSERT OR IGNORE INTO tahsilat_firms (name, sort_order) VALUES (?, ?)', [name, index + 1]);
  }
  db.run(`CREATE TABLE IF NOT EXISTS tediye_shared_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    state_json TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER,
    updated_by_username TEXT
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS app_seed_markers (
    seed_key TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const defaultTediyeBanks = [
    '004-İLLER BANKASI',
    '010-ZİRAAT BANKASI',
    '012-HALK BANKASI',
    '014-SINAİ KALK. BANKASI',
    '015-VAKIFLAR BANKASI',
    '016-IHRACAT KREDI BANKASI',
    '017-TÜRKİYE KALKINMA',
    '029-BIRLESIK FON BANKASI',
    '032-EKONOMİ BANKASI',
    '046-AKBANK',
    '059-ŞEKERBANK T.',
    '060-TÜRK TİCARET BANKASI',
    '062-GARANTİ BANKASI',
    '064-İŞ BANKASI',
    '067-YAPI VE KREDİ BANKASI',
    '088-TASFİYE HALİNDE THE ROYAL BANK OF SCOTLAND PLC.',
    '091-ARAP TÜRK BANKASI',
    '092-CITIBANK',
    '094-BANK MELLAT TÜRKİYE',
    '096-TURKISHBANK',
    '098-JP MORGAN CHASE',
    '099-ING BANK',
    '100-ADABANK',
    '103-FİBABANKA',
    '108-TURKLAND BANK',
    '109-ICBC TURKEY BANK',
    '111-QNB BANK',
    '115-DEUTSCHE BANK',
    '116-PASHA YATIRIM',
    '121-STANDARD CHARTERED',
    '122-SOCIETE GENERALE',
    '123-HSBC BANK',
    '124-ALTERNATİFBANK',
    '125-BURGAN BANK',
    '129-BANK OF AMERICA YATIRIM BANK',
    '132-İSTANBUL TAKAS VE SAKLAMA BANKASI',
    '134-DENİZBANK',
    '135-ANADOLUBANK',
    '137-RABOBANK',
    '138-DİLER YATIRIM',
    '139-GSD YATIRIM',
    '141-NUROL YATIRIM',
    '142-BANKPOZITIF',
    '143-AKTIF YATIRIM',
    '146-ODEA BANK',
    '147-MUFG BANK TURKEY',
    '148-INTESA SANPAOLO',
    '150-GOLDEN GLOBAL',
    '152-DESTEK YATIRIM',
    '153-MİSYON YATIRIM',
    '155-Q YATIRIM',
    '203-ALBARAKA TURK',
    '205-KUVEYT TURK',
    '206-TURKIYE FINANS',
    '208-ASYA KATILIM',
    '209-ZİRAAT KATILIM',
    '210-VAKIF KATILIM',
    '211-TÜRKİYE EMLAK KATILIM',
    '214-DÜNYA KATILIM',
    '400-ORTA KASA',
  ];
  if (!getOne(db, "SELECT seed_key FROM app_seed_markers WHERE seed_key = 'tediye-banks-csv-v1'")) {
    defaultTediyeBanks.forEach((name, index) => {
      db.run('INSERT INTO tediye_banks (name, sort_order) VALUES (?, ?)', [name, index + 1]);
    });
    db.run("INSERT INTO app_seed_markers (seed_key) VALUES ('tediye-banks-csv-v1')");
  }
  db.run(`CREATE TABLE IF NOT EXISTS obim_delivery_locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    list_type TEXT NOT NULL CHECK (list_type IN ('delivery','city','branch')),
    name TEXT NOT NULL COLLATE NOCASE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(list_type, name)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS obim_machines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    machine_no TEXT NOT NULL COLLATE NOCASE UNIQUE,
    speed REAL,
    area TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const obimMachineColumns = getAll(db, 'PRAGMA table_info(obim_machines)').map((column) => column.name);
  if (!obimMachineColumns.includes('area')) db.run("ALTER TABLE obim_machines ADD COLUMN area TEXT NOT NULL DEFAULT ''");
  db.run(`CREATE TABLE IF NOT EXISTS obim_machine_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS obim_fark_tutanak_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    report_date TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    username TEXT NOT NULL,
    display_name TEXT NOT NULL,
    personnel_no TEXT NOT NULL DEFAULT '',
    headers_json TEXT NOT NULL,
    rows_json TEXT NOT NULL,
    recorded_at TEXT NOT NULL,
    UNIQUE(report_date, user_id)
  )`);
  const obimFarkRecordColumns = getAll(db, 'PRAGMA table_info(obim_fark_tutanak_records)').map((column) => column.name);
  if (!obimFarkRecordColumns.includes('personnel_no')) {
    db.run("ALTER TABLE obim_fark_tutanak_records ADD COLUMN personnel_no TEXT NOT NULL DEFAULT ''");
    db.run(`UPDATE obim_fark_tutanak_records
      SET personnel_no = COALESCE((SELECT personnel_no FROM users WHERE users.id = obim_fark_tutanak_records.user_id), '')`);
  }
  db.run('CREATE INDEX IF NOT EXISTS idx_obim_fark_tutanak_date ON obim_fark_tutanak_records(report_date DESC)');
  if (!getOne(db, "SELECT seed_key FROM app_seed_markers WHERE seed_key = 'obim-delivery-locations-v1'")) {
    const defaultObimDeliveryGroups = [
      {
        type: 'delivery',
        names: [
          'Ankara Merkez', 'İstanbul Avrupa', 'İstanbul Anadolu', 'İzmir', 'Bursa',
          'Adana', 'Antalya', 'Konya', 'Gaziantep', 'Kayseri',
          'Samsun', 'Eskişehir', 'Trabzon', 'Mersin', 'Diyarbakır',
          'Erzurum', 'Van', 'Malatya', 'Manisa', 'Tekirdağ',
        ],
      },
      {
        type: 'city',
        names: [
          'İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Adana', 'Konya', 'Gaziantep',
          'Şanlıurfa', 'Mersin', 'Kayseri', 'Eskişehir', 'Diyarbakır', 'Samsun', 'Trabzon',
          'Malatya', 'Erzurum', 'Van', 'Manisa', 'Balıkesir', 'Denizli', 'Sakarya', 'Aydın',
          'Tekirdağ', 'Çorum', 'Kocaeli', 'Hatay', 'Afyonkarahisar', 'Zonguldak', 'Kütahya',
        ],
      },
      {
        type: 'branch',
        names: [
          'TCMB ADANA ŞUBESİ', 'TCMB ANKARA ŞUBESİ', 'MONY', 'KMPD',
          'TCMB KASTAMONU BANKNOT DEPOSU', 'TCMB ÇORUM BANKNOT DEPOSU',
          'K.K.T.C. MERKEZ BANKASI A.Ş.', 'TCMB ANTALYA ŞUBESİ', 'TCMB BURSA ŞUBESİ',
          'TCMB DENİZLİ ŞUBESİ', 'TCMB DİYARBAKIR ŞUBESİ', 'TCMB EDİRNE ŞUBESİ',
          'TCMB ERZURUM ŞUBESİ', 'TCMB ESKİŞEHİR ŞUBESİ', 'TCMB GAZİANTEP ŞUBESİ',
          'TCMB İSKENDERUN ŞUBESİ', 'TCMB İSTANBUL ŞUBESİ', 'TCMB İSTANBUL KARAKÖY',
          'TCMB İSTANBUL KUYUMCUKENT', 'TCMB İZMİR ŞUBESİ', 'TCMB İZMİT ŞUBESİ',
          'TCMB KAYSERİ ŞUBESİ', 'TCMB KONYA ŞUBESİ', 'TCMB MALATYA ŞUBESİ',
          'TCMB MERSİN ŞUBESİ', 'TCMB SAMSUN ŞUBESİ', 'TCMB TRABZON ŞUBESİ', 'TCMB VAN ŞUBESİ',
        ],
      },
    ];
    defaultObimDeliveryGroups.forEach(({ type, names }) => {
      names.forEach((name, index) => {
        db.run('INSERT INTO obim_delivery_locations (list_type, name, sort_order) VALUES (?, ?, ?)', [type, name, index + 1]);
      });
    });
    db.run("INSERT INTO app_seed_markers (seed_key) VALUES ('obim-delivery-locations-v1')");
  }
  if (!getOne(db, "SELECT seed_key FROM app_seed_markers WHERE seed_key = 'obim-machines-v1'")) {
    const defaultObimMachines = ['M7-96', 'M7-115', 'M7-281', 'M7-282', 'M7-283', 'M7-673', 'M7-674', 'M7-775', 'M7-1495'];
    defaultObimMachines.forEach((machineNo, index) => {
      db.run('INSERT INTO obim_machines (machine_no, sort_order) VALUES (?, ?)', [machineNo, index + 1]);
    });
    db.run("INSERT INTO app_seed_markers (seed_key) VALUES ('obim-machines-v1')");
  }
  db.run(`CREATE TABLE IF NOT EXISTS tediye_nhf_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    bank_name TEXT NOT NULL COLLATE NOCASE,
    firm_name TEXT NOT NULL COLLATE NOCASE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_tediye_nhf_bank ON tediye_nhf_assignments(bank_name COLLATE NOCASE)');
  db.run(`CREATE TABLE IF NOT EXISTS tediye_nhf_firms (
    id INTEGER PRIMARY KEY CHECK (id BETWEEN 1 AND 5),
    name TEXT NOT NULL COLLATE NOCASE,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  if (!getOne(db, "SELECT seed_key FROM app_seed_markers WHERE seed_key = 'tediye-nhf-csv-v1'")) {
    ['BANTAŞ', 'DESMER', 'LOOMIS', 'PTT', 'BRINKS-2'].forEach((name, index) => {
      db.run('INSERT OR REPLACE INTO tediye_nhf_firms (id, name) VALUES (?, ?)', [index + 1, name]);
    });
    const defaultNfhAssignments = [
      ['032-EKONOMİ BANKASI', 'BANTAŞ'], ['134-DENİZBANK', 'BANTAŞ'], ['111-QNB BANK', 'BANTAŞ'],
      ['135-ANADOLUBANK', 'BANTAŞ'], ['125-BURGAN BANK', 'BANTAŞ'], ['123-HSBC BANK', 'BANTAŞ'],
      ['146-ODEA BANK', 'BANTAŞ'], ['015-VAKIFLAR BANKASI', 'DESMER'], ['210-VAKIF KATILIM', 'DESMER'],
      ['205-KUVEYT TURK', 'DESMER'], ['059-ŞEKERBANK T.', 'DESMER'], ['124-ALTERNATİFBANK', 'DESMER'],
      ['099-ING BANK', 'DESMER'], ['103-FİBABANKA', 'DESMER'], ['203-ALBARAKA TURK', 'DESMER'],
      ['206-TURKIYE FINANS', 'DESMER'], ['108-TURKLAND BANK', 'DESMER'], ['096-TURKISHBANK', 'DESMER'],
      ['060-TÜRK TİCARET BANKASI', 'DESMER'], ['067-YAPI VE KREDİ BANKASI', 'LOOMIS'],
      ['211-TÜRKİYE EMLAK KATILIM', 'PTT'], ['143-AKTIF YATIRIM', 'PTT'],
    ];
    defaultNfhAssignments.forEach(([bankName, firmName], index) => {
      db.run('INSERT INTO tediye_nhf_assignments (bank_name, firm_name, sort_order) VALUES (?, ?, ?)', [bankName, firmName, index + 1]);
    });
    db.run("INSERT INTO app_seed_markers (seed_key) VALUES ('tediye-nhf-csv-v1')");
  }
  db.run(`CREATE TABLE IF NOT EXISTS personnel_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL CHECK (category IN ('birim','mudurluk','unvan','pozisyon','servis')),
    value TEXT NOT NULL COLLATE NOCASE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(category, value)
  )`);
  const optionSchema = getOne(db, "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'personnel_options'")?.sql || '';
  const optionColumns = getAll(db, 'PRAGMA table_info(personnel_options)').map((column) => column.name);
  if (!optionColumns.includes('sort_order')) {
    db.run('ALTER TABLE personnel_options ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
  }
  if (!optionSchema.includes("'servis'") || !optionSchema.includes("'pozisyon'")) {
    db.run(`CREATE TABLE personnel_options_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL CHECK (category IN ('birim','mudurluk','unvan','pozisyon','servis')),
      value TEXT NOT NULL COLLATE NOCASE,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(category, value)
    )`);
    db.run('INSERT INTO personnel_options_new (id, category, value, sort_order, created_at, updated_at) SELECT id, category, value, sort_order, created_at, updated_at FROM personnel_options');
    db.run('DROP TABLE personnel_options');
    db.run('ALTER TABLE personnel_options_new RENAME TO personnel_options');
  }
  for (const [category, column] of [['birim','birim'],['mudurluk','mudurluk'],['unvan','unvan'],['pozisyon','pozisyon'],['servis','servis']]) {
    db.run(`INSERT OR IGNORE INTO personnel_options (category, value)
      SELECT ?, TRIM(${column}) FROM personnel_records WHERE TRIM(${column}) <> ''`, [category]);
  }
  // TCMB official branch directory: https://www.tcmb.gov.tr/wps/wcm/connect/TR/TCMB+TR/Main+Menu/Banka+Hakkinda/Iletisim/Subeler_
  const tcmbBranches = [
    'Adana Şubesi', 'Ankara Şubesi', 'Antalya Şubesi', 'Bursa Şubesi', 'Denizli Şubesi',
    'Diyarbakır Şubesi', 'Edirne Şubesi', 'Erzurum Şubesi', 'Eskişehir Şubesi', 'Gaziantep Şubesi',
    'İskenderun Şubesi', 'İstanbul Şubesi', 'İzmir Şubesi', 'İzmit Şubesi', 'Kayseri Şubesi',
    'Konya Şubesi', 'Malatya Şubesi', 'Mersin Şubesi', 'Samsun Şubesi', 'Trabzon Şubesi', 'Van Şubesi',
  ];
  for (const branch of tcmbBranches) db.run("INSERT OR IGNORE INTO personnel_options (category, value) VALUES ('birim', ?)", [branch]);
  const personnelTitles = [
    'Başveznedar', 'Başveznedar Yardımcısı', 'Kıdemli Veznedar', 'Veznedar', 'Veznedar Yardımcısı',
    'Müdür', 'Müdür Yardımcısı', 'Başuzman', 'Kıdemli Uzman', 'Uzman', 'Kıdemli Yetkili',
    'Yetkili Yardımcısı', 'Kıdemli Yönetici Asistanı', 'Sorumlu', 'Kıdemli İdari Operasyon Yetkilisi',
    'İdari Operasyon Yetkilisi', 'Kıdemli Bilgisayar İşletmeni', 'Kıdemli Teknisyen', 'Teknisyen',
    'Güvenlik Amiri', 'Güvenlik Yetkilisi', 'Kıdemli Güvenlik Görevlisi', 'Güvenlik Görevlisi',
    'Kıdemli Şoför', 'Şoför', 'Hizmet Görevlisi',
  ];
  for (const [index, title] of personnelTitles.entries()) {
    db.run("INSERT OR IGNORE INTO personnel_options (category, value, sort_order) VALUES ('unvan', ?, ?)", [title, index + 1]);
    db.run("UPDATE personnel_options SET sort_order = ? WHERE category = 'unvan' AND value = ? AND sort_order = 0", [index + 1, title]);
    db.run("INSERT OR IGNORE INTO personnel_options (category, value, sort_order) VALUES ('pozisyon', ?, ?)", [title, index + 1]);
    db.run("UPDATE personnel_options SET sort_order = ? WHERE category = 'pozisyon' AND value = ? AND sort_order = 0", [index + 1, title]);
  }
  db.run(`CREATE TABLE IF NOT EXISTS personnel_sort_preferences (
    category TEXT PRIMARY KEY CHECK (category IN ('servis','pozisyon','unvan')),
    sort_order INTEGER NOT NULL CHECK (sort_order BETWEEN 1 AND 3),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run("INSERT OR IGNORE INTO personnel_sort_preferences (category, sort_order) VALUES ('servis', 1), ('pozisyon', 2), ('unvan', 3)");
  db.run(`CREATE TABLE IF NOT EXISTS cash_state_rows (
    row_index INTEGER PRIMARY KEY CHECK (row_index BETWEEN 0 AND 8),
    row_name TEXT NOT NULL UNIQUE,
    value_200 INTEGER NOT NULL DEFAULT 0 CHECK (value_200 >= 0),
    value_100 INTEGER NOT NULL DEFAULT 0 CHECK (value_100 >= 0),
    value_50 INTEGER NOT NULL DEFAULT 0 CHECK (value_50 >= 0),
    value_20 INTEGER NOT NULL DEFAULT 0 CHECK (value_20 >= 0),
    value_10 INTEGER NOT NULL DEFAULT 0 CHECK (value_10 >= 0),
    value_5 INTEGER NOT NULL DEFAULT 0 CHECK (value_5 >= 0),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS cash_state_meta (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    saved_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER REFERENCES users(id)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS cash_state_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    saved_at TEXT NOT NULL,
    updated_by INTEGER REFERENCES users(id),
    state_json TEXT NOT NULL,
    captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS cash_backup_adjustments (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    adjustment_key TEXT NOT NULL,
    value INTEGER NOT NULL CHECK (value >= 0),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, adjustment_key)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS get_request_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_url TEXT NOT NULL DEFAULT '',
    raw_response TEXT NOT NULL,
    parsed_json TEXT,
    dataset_key TEXT NOT NULL DEFAULT '',
    record_date TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_by_username TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const getRequestColumns = getAll(db, 'PRAGMA table_info(get_request_records)').map((column) => column.name);
  for (const [column, definition] of [
    ['dataset_key', "TEXT NOT NULL DEFAULT ''"],
    ['record_date', "TEXT NOT NULL DEFAULT ''"],
    ['created_by', 'INTEGER REFERENCES users(id)'],
    ['created_by_username', "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!getRequestColumns.includes(column)) db.run(`ALTER TABLE get_request_records ADD COLUMN ${column} ${definition}`);
  }
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_get_request_dataset_date ON get_request_records(dataset_key, record_date) WHERE dataset_key <> \'\' AND record_date <> \'\'');
  db.run(`CREATE TABLE IF NOT EXISTS get_request_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id INTEGER NOT NULL REFERENCES get_request_records(id) ON DELETE CASCADE,
    bulundugu_sube_depo_vm_durum_adi TEXT NOT NULL DEFAULT '',
    islem_tarihi TEXT NOT NULL DEFAULT '',
    kupur_kodu TEXT NOT NULL DEFAULT '',
    islem_referansi TEXT NOT NULL DEFAULT '',
    kap_islenmis_id TEXT NOT NULL DEFAULT '',
    sube_depo_vm_durum_adi TEXT NOT NULL DEFAULT '',
    katilimci_adi TEXT NOT NULL DEFAULT '',
    kap_no TEXT NOT NULL DEFAULT '',
    paket_sayisi TEXT NOT NULL DEFAULT '',
    kap_sayim_durum_kodu TEXT NOT NULL DEFAULT '',
    kap_turu TEXT NOT NULL DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_by_username TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const getRequestItemColumns = getAll(db, 'PRAGMA table_info(get_request_items)').map((column) => column.name);
  if (getRequestItemColumns.includes('kap_islenmemis_id') && !getRequestItemColumns.includes('kap_islenmis_id')) {
    db.run("ALTER TABLE get_request_items ADD COLUMN kap_islenmis_id TEXT NOT NULL DEFAULT ''");
    db.run("UPDATE get_request_items SET kap_islenmis_id = kap_islenmemis_id WHERE kap_islenmis_id = ''");
  }
  const refreshedGetRequestItemColumns = getAll(db, 'PRAGMA table_info(get_request_items)').map((column) => column.name);
  for (const [column, definition] of [
    ['created_by', 'INTEGER REFERENCES users(id)'],
    ['created_by_username', "TEXT NOT NULL DEFAULT ''"],
  ]) {
    if (!refreshedGetRequestItemColumns.includes(column)) db.run(`ALTER TABLE get_request_items ADD COLUMN ${column} ${definition}`);
  }
  db.run(`CREATE TABLE IF NOT EXISTS get_request_definitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL DEFAULT '',
    page_path TEXT NOT NULL DEFAULT '',
    request_url TEXT NOT NULL DEFAULT '',
    dataset_key TEXT NOT NULL DEFAULT '',
    payload TEXT NOT NULL DEFAULT '',
    request_headers TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  if (!getOne(db, 'SELECT id FROM get_request_definitions LIMIT 1')) {
    db.run('INSERT INTO get_request_definitions (name) VALUES (?)', ['']);
  }
  const refreshedGetRequestColumns = getAll(db, 'PRAGMA table_info(get_request_records)').map((column) => column.name);
  if (!refreshedGetRequestColumns.includes('definition_id')) {
    db.run('ALTER TABLE get_request_records ADD COLUMN definition_id INTEGER REFERENCES get_request_definitions(id) ON DELETE CASCADE');
  }
  db.run(`UPDATE get_request_records
    SET definition_id = (
      SELECT d.id FROM get_request_definitions d
      WHERE d.dataset_key <> ''
        AND d.dataset_key = get_request_records.dataset_key
      ORDER BY d.id
      LIMIT 1
    )
    WHERE definition_id IS NULL
      AND dataset_key <> ''
      AND EXISTS (
        SELECT 1 FROM get_request_definitions d
        WHERE d.dataset_key <> ''
          AND d.dataset_key = get_request_records.dataset_key
      )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_get_request_records_definition ON get_request_records(definition_id, record_date)');
  db.run(`CREATE TABLE IF NOT EXISTS get_request_fields (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    definition_id INTEGER NOT NULL REFERENCES get_request_definitions(id) ON DELETE CASCADE,
    field_key TEXT NOT NULL,
    field_type TEXT NOT NULL DEFAULT 'text',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (definition_id, field_key)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS get_request_parameters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    definition_id INTEGER NOT NULL REFERENCES get_request_definitions(id) ON DELETE CASCADE,
    parameter_key TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    parameter_type TEXT NOT NULL DEFAULT 'text' CHECK (parameter_type IN ('text','number','date')),
    required INTEGER NOT NULL DEFAULT 0 CHECK (required IN (0,1)),
    default_value TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (definition_id, parameter_key)
  )`);
  const getRequestParameterColumns = getAll(db, 'PRAGMA table_info(get_request_parameters)').map((column) => column.name);
  if (!getRequestParameterColumns.includes('options_json')) {
    db.run("ALTER TABLE get_request_parameters ADD COLUMN options_json TEXT NOT NULL DEFAULT '[]'");
  }
  db.run(`CREATE TABLE IF NOT EXISTS get_request_payloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    definition_id INTEGER NOT NULL REFERENCES get_request_definitions(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    payload TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (definition_id, name)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS get_request_rows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL REFERENCES get_request_records(id) ON DELETE CASCADE,
    row_index INTEGER NOT NULL,
    row_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (record_id, row_index)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_get_request_rows_record ON get_request_rows(record_id, row_index)');
  db.run(`CREATE TABLE IF NOT EXISTS excel_import_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    dataset_key TEXT NOT NULL,
    file_name TEXT NOT NULL,
    sheet_name TEXT NOT NULL DEFAULT '',
    record_date TEXT NOT NULL,
    headers_json TEXT NOT NULL,
    row_count INTEGER NOT NULL CHECK (row_count > 0),
    created_by INTEGER REFERENCES users(id),
    created_by_username TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS excel_import_rows (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    record_id INTEGER NOT NULL REFERENCES excel_import_records(id) ON DELETE CASCADE,
    row_index INTEGER NOT NULL,
    row_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (record_id, row_index)
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_excel_import_rows_record ON excel_import_rows(record_id, row_index)');
  db.run(`CREATE TABLE IF NOT EXISTS movement_group_annotations (
    group_key TEXT PRIMARY KEY,
    group_number TEXT NOT NULL,
    updated_by_user_id INTEGER REFERENCES users(id),
    updated_by_username TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS movement_group_people (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_key TEXT NOT NULL,
    personnel_id INTEGER REFERENCES personnel_records(id),
    role TEXT NOT NULL CHECK (role IN ('committee_chair', 'committee_member', 'security', 'driver', 'aircraft_crew')),
    full_name TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('ankara', 'counterparty')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_by_user_id INTEGER REFERENCES users(id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const movementPeopleSchema = getOne(db, `SELECT sql FROM sqlite_master
    WHERE type = 'table' AND name = 'movement_group_people'`)?.sql || '';
  if (!movementPeopleSchema.includes("'aircraft_crew'") || !movementPeopleSchema.includes('personnel_id')) {
    db.run('BEGIN');
    try {
      db.run('ALTER TABLE movement_group_people RENAME TO movement_group_people_legacy');
      db.run(`CREATE TABLE movement_group_people (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        group_key TEXT NOT NULL,
        personnel_id INTEGER REFERENCES personnel_records(id),
        role TEXT NOT NULL CHECK (role IN ('committee_chair', 'committee_member', 'security', 'driver', 'aircraft_crew')),
        full_name TEXT NOT NULL,
        side TEXT NOT NULL CHECK (side IN ('ankara', 'counterparty')),
        sort_order INTEGER NOT NULL DEFAULT 0,
        updated_by_user_id INTEGER REFERENCES users(id),
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      db.run(`INSERT INTO movement_group_people
        (id, group_key, personnel_id, role, full_name, side, sort_order, updated_by_user_id, updated_at)
        SELECT id, group_key, NULL, role, full_name, side, sort_order, updated_by_user_id, updated_at
        FROM movement_group_people_legacy`);
      db.run('DROP TABLE movement_group_people_legacy');
      db.run('COMMIT');
    } catch (error) {
      try { db.run('ROLLBACK'); } catch (rollbackError) {
        console.error('Grup görevlileri tablosu yükseltme geri alma hatası:', rollbackError);
      }
      throw error;
    }
  }
  db.run('CREATE INDEX IF NOT EXISTS idx_movement_group_people_key ON movement_group_people(group_key, sort_order, id)');
  db.run(`CREATE TABLE IF NOT EXISTS movement_group_transport (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_key TEXT NOT NULL,
    transport_type TEXT NOT NULL CHECK (transport_type IN ('armored_vehicle', 'escort_vehicle', 'police_escort', 'aircraft', 'nhf')),
    details TEXT NOT NULL DEFAULT '',
    side TEXT NOT NULL CHECK (side IN ('ankara', 'counterparty')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_by_user_id INTEGER REFERENCES users(id),
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run('CREATE INDEX IF NOT EXISTS idx_movement_group_transport_key ON movement_group_transport(group_key, sort_order, id)');
  const uniqueExcelImportDateIndex = getAll(db, "PRAGMA index_list('excel_import_records')").find((index) => {
    const tableConstraintIndex = index.origin === 'u' ||
      (!index.origin && String(index.name).startsWith('sqlite_autoindex_excel_import_records_'));
    if (!index.unique || !tableConstraintIndex) return false;
    const indexName = String(index.name).replace(/'/g, "''");
    const columns = getAll(db, `PRAGMA index_info('${indexName}')`).map((column) => column.name);
    return columns.length === 2 && columns[0] === 'dataset_key' && columns[1] === 'record_date';
  });
  if (uniqueExcelImportDateIndex) {
    db.run('PRAGMA foreign_keys = OFF');
    try {
      db.run('BEGIN');
      db.run(`CREATE TABLE excel_import_records_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        dataset_key TEXT NOT NULL,
        file_name TEXT NOT NULL,
        sheet_name TEXT NOT NULL DEFAULT '',
        record_date TEXT NOT NULL,
        headers_json TEXT NOT NULL,
        row_count INTEGER NOT NULL CHECK (row_count > 0),
        created_by INTEGER REFERENCES users(id),
        created_by_username TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      db.run(`INSERT INTO excel_import_records_v2
        (id, dataset_key, file_name, sheet_name, record_date, headers_json, row_count, created_by, created_by_username, created_at)
        SELECT id, dataset_key, file_name, sheet_name, record_date, headers_json, row_count, created_by, created_by_username, created_at
        FROM excel_import_records`);
      db.run('DROP TABLE excel_import_records');
      db.run('ALTER TABLE excel_import_records_v2 RENAME TO excel_import_records');
      db.run('COMMIT');
    } catch (error) {
      try { db.run('ROLLBACK'); } catch (rollbackError) { console.error(rollbackError); }
      throw error;
    } finally {
      db.run('PRAGMA foreign_keys = ON');
    }
  }
  const businessDateOnlyKeys = EXCEL_IMPORT_DATASETS
    .filter((dataset) => dataset.duplicateRule === 'business-date')
    .map((dataset) => `'${dataset.key.replace(/'/g, "''")}'`);
  const recordDateIndexFilter = businessDateOnlyKeys.length
    ? ` WHERE dataset_key NOT IN (${businessDateOnlyKeys.join(', ')})`
    : '';
  db.run('DROP INDEX IF EXISTS idx_excel_import_dataset_record_date');
  db.run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_excel_import_dataset_record_date
    ON excel_import_records(dataset_key, record_date)${recordDateIndexFilter}`);
  db.run(`CREATE TABLE IF NOT EXISTS excel_import_business_dates (
    dataset_key TEXT NOT NULL,
    business_date TEXT NOT NULL,
    record_id INTEGER NOT NULL REFERENCES excel_import_records(id) ON DELETE CASCADE,
    UNIQUE (dataset_key, business_date)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS excel_import_migrations (
    migration_key TEXT PRIMARY KEY,
    completed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const businessDateMigration = 'backfill-delivery-irregularity-dates-v1';
  if (!getOne(db, 'SELECT migration_key FROM excel_import_migrations WHERE migration_key = ?', [businessDateMigration])) {
    const priorRecords = getAll(db, `SELECT id, headers_json FROM excel_import_records WHERE dataset_key = ?`,
      [deliveryIrregularitiesDataset.key]);
    priorRecords.forEach((record) => {
      const headers = JSON.parse(record.headers_json);
      const dateHeader = headers.find((header) =>
        deliveryIrregularitiesDataset.businessDateHeaders.some((alias) =>
          normalizeExcelHeader(alias) === normalizeExcelHeader(header)));
      if (!dateHeader) return;
      const priorRows = getAll(db, 'SELECT row_json FROM excel_import_rows WHERE record_id = ?', [record.id]);
      priorRows.forEach((item) => {
        const row = JSON.parse(item.row_json);
        const businessDate = parseExcelBusinessDate(row[dateHeader]);
        if (businessDate) {
          run(db, `INSERT OR IGNORE INTO excel_import_business_dates (dataset_key, business_date, record_id)
            VALUES (?, ?, ?)`, [deliveryIrregularitiesDataset.key, businessDate, record.id]);
        }
      });
    });
    run(db, 'INSERT INTO excel_import_migrations (migration_key) VALUES (?)', [businessDateMigration]);
  }
  migrateCashStateFromJson(db);
  if (!getOne(db, 'SELECT id FROM cash_state_history LIMIT 1')) saveCashHistorySnapshot(db);
  saveDatabase(db, databasePath);

  const bootstrapPassword = process.env.ADMIN_PASSWORD;
  if (bootstrapPassword && !getOne(db, 'SELECT id FROM users WHERE role = ?', ['admin'])) {
    const username = (process.env.ADMIN_USERNAME || 'admin').trim();
    const passwordHash = await hashPassword(bootstrapPassword);
    run(db, 'INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)',
      [username, 'Sistem Yöneticisi', passwordHash, 'admin']);
    saveDatabase(db, databasePath);
    console.log(`İlk yönetici hesabı oluşturuldu: ${username}`);
  }
  return db;
});

function saveDatabase(db, filePath) {
  fs.writeFileSync(filePath, Buffer.from(db.export()), { flag: 'w' });
}

function migrateUsers(db) {
  const columns = getAll(db, 'PRAGMA table_info(users)').map((column) => column.name);
  const schema = getOne(db, "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")?.sql || '';
  const requiredColumns = ['email', 'phone', 'personnel_no', 'gender', 'signature_authority', 'k_sicil', 'unit', 'updated_at'];
  if (requiredColumns.every((column) => columns.includes(column)) && roles.every((role) => schema.includes(role.id))) return;

  const select = (column, fallback = "''") => columns.includes(column) ? column : fallback;
  const roleCase = `CASE role
    WHEN 'viewer' THEN 'vezne_buro'
    WHEN 'operator' THEN 'veznedar'
    WHEN 'accountant' THEN 'mudur_yardimcisi'
    WHEN 'supervisor' THEN 'mudur'
    WHEN 'admin' THEN 'admin'
    ELSE role END`;
  db.run('PRAGMA foreign_keys = OFF');
  db.run(`CREATE TABLE users_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL COLLATE NOCASE UNIQUE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    personnel_no TEXT,
    gender TEXT NOT NULL DEFAULT '',
    signature_authority TEXT NOT NULL DEFAULT '',
    k_sicil TEXT NOT NULL DEFAULT '',
    unit TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (${roleCheckSql})),
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`INSERT INTO users_new (id, username, display_name, email, phone, personnel_no, gender, signature_authority, k_sicil, unit, password_hash, role, active, created_at, updated_at)
    SELECT id, username, display_name, ${select('email')}, ${select('phone')}, ${select('personnel_no')}, ${select('gender')}, ${select('signature_authority')}, ${select('k_sicil')}, ${select('unit')}, password_hash, ${roleCase}, active, ${select('created_at', 'CURRENT_TIMESTAMP')}, ${select('updated_at', 'CURRENT_TIMESTAMP')} FROM users`);
  db.run('DROP TABLE users');
  db.run('ALTER TABLE users_new RENAME TO users');
  db.run('PRAGMA foreign_keys = ON');
}

function getOne(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    return statement.step() ? statement.getAsObject() : null;
  } finally {
    statement.free();
  }
}

function getAll(db, sql, params = []) {
  const statement = db.prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function run(db, sql, params = []) {
  db.run(sql, params);
  return db.exec('SELECT last_insert_rowid() AS id')[0]?.values[0][0];
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derivedKey = await scrypt(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const actualKey = await scrypt(password, salt, 64);
  const expectedKey = Buffer.from(key, 'hex');
  return actualKey.length === expectedKey.length && crypto.timingSafeEqual(actualKey, expectedKey);
}

function cookieOptions(maxAge) {
  const secure = process.env.COOKIE_SECURE === '1';
  return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function readCookie(req, name) {
  const raw = req.headers.cookie || '';
  const entry = raw.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

function publicUser(user) {
  return {
    id: user.id, username: user.username, displayName: user.display_name, email: user.email || '',
    phone: user.phone || '', personnelNo: user.personnel_no || '', gender: user.gender || '',
    signatureAuthority: user.signature_authority || '', kSicil: user.k_sicil || '', unit: user.unit || '',
    role: user.role, active: Boolean(user.active),
  };
}

async function requireUser(req, res, next) {
  try {
    const db = await databaseReady;
    const token = readCookie(req, SESSION_COOKIE);
    if (!token) return res.status(401).json({ error: 'Oturum açmanız gerekiyor.' });
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const session = getOne(db, `SELECT s.id AS session_id, s.expires_at, u.id, u.username, u.display_name,
        u.personnel_no, u.role, u.active
      FROM user_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.logout_at IS NULL`, [tokenHash]);
    if (!session || !session.active || new Date(session.expires_at) <= new Date()) {
      if (session) {
        db.run('UPDATE user_sessions SET logout_at = CURRENT_TIMESTAMP WHERE id = ?', [session.session_id]);
        saveDatabase(db, databasePath);
      }
      res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieOptions(0)}`);
      return res.status(401).json({ error: 'Oturumunuz sona ermiş. Yeniden giriş yapın.' });
    }
    // Saving exports the full SQLite file, so persist session activity at most once per minute.
    db.run(`UPDATE user_sessions SET last_seen_at = CURRENT_TIMESTAMP
      WHERE id = ? AND last_seen_at <= datetime('now', '-1 minute')`, [session.session_id]);
    if (db.getRowsModified()) saveDatabase(db, databasePath);
    req.auth = { user: publicUser(session), sessionId: session.session_id };
    req.db = db;
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.auth?.user.role !== 'admin') return res.status(403).json({ error: 'Bu sayfa yalnızca admin kullanıcılarına açıktır.' });
  next();
}

function requirePageUser(req, res, next) {
  if (!readCookie(req, SESSION_COOKIE)) return res.redirect('/login');
  requireUser(req, res, (error) => {
    if (error) return next(error);
    if (res.headersSent) return;
    next();
  });
}

function requireMenuPath(pagePath) {
  return (req, res, next) => {
    if (req.auth?.user.role === 'admin') return next();
    const item = getOne(req.db, 'SELECT id FROM menu_items WHERE page_path = ? AND active = 1', [pagePath]);
    if (!item || !getOne(req.db, 'SELECT 1 AS allowed FROM menu_item_roles WHERE menu_item_id = ? AND role_id = ?', [item.id, req.auth.user.role])) {
      return res.status(403).send('Bu sayfaya erişim yetkiniz yok.');
    }
    next();
  };
}

const tlReportPagePaths = {
  giris: '/tl-giris-raporu',
  cikis: '/tl-cikis-raporu',
};

function requireTlReportPage(req, res, next) {
  if (!Object.hasOwn(tlReportPagePaths, req.params.reportType)) return res.sendStatus(404);
  const pagePath = tlReportPagePaths[req.params.reportType];
  return requireMenuPath(pagePath)(req, res, next);
}

function validTlReportDate(reportDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(reportDate);
  return match && validDateParts(Number(match[1]), Number(match[2]), Number(match[3])) === reportDate;
}

function validTlReportSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
      !settings.labels || typeof settings.labels !== 'object' || Array.isArray(settings.labels) ||
      !Array.isArray(settings.extraRows) ||
      !Number.isSafeInteger(settings.nextCustomIndex) ||
      !Number.isSafeInteger(settings.fersudeCustomIndex)) return false;
  const rowIds = settings.extraRows.map((row) => row?.id);
  const highestId = rowIds.reduce((highest, id) => Math.max(highest, id), 0);
  return Object.entries(settings.labels).length <= 200 &&
    Object.entries(settings.labels).every(([key, label]) =>
      key.length <= 100 && typeof label === 'string' && label.length <= 100) &&
    settings.extraRows.length <= 500 &&
    settings.extraRows.every((row) => row && Number.isSafeInteger(row.id) &&
      row.id > 0 && typeof row.label === 'string' && row.label.length <= 40) &&
    new Set(rowIds).size === rowIds.length &&
    settings.nextCustomIndex > highestId &&
    settings.fersudeCustomIndex > 0 &&
    !rowIds.includes(settings.fersudeCustomIndex) &&
    settings.nextCustomIndex > settings.fersudeCustomIndex;
}

function publicTlReportRecord(record, user) {
  return {
    username: record.owner_username,
    displayName: record.owner_display_name,
    savedAt: record.saved_at,
    version: Number(record.version),
    isMine: Number(record.owner_user_id) === user.id,
  };
}

function getTlReportData(req, res, next) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const { reportType, reportDate } = req.params;
    if (!validTlReportDate(reportDate)) return res.status(400).json({ error: 'Geçerli bir rapor tarihi gönderin.' });
    const record = getOne(req.db, `SELECT data_json, settings_json, owner_user_id, owner_username,
        owner_display_name, saved_at, version
      FROM tl_report_records WHERE report_type = ? AND report_date = ?`, [reportType, reportDate]);
    const settingsRecord = record || getOne(req.db, `SELECT settings_json
      FROM tl_report_records WHERE report_type = ? ORDER BY saved_at DESC, rowid DESC LIMIT 1`, [reportType]);
    if (!record) {
      return res.json({
        found: false,
        data: null,
        settings: settingsRecord ? JSON.parse(settingsRecord.settings_json) : null,
        record: null,
      });
    }
    res.json({
      found: true,
      data: JSON.parse(record.data_json),
      settings: JSON.parse(record.settings_json),
      record: publicTlReportRecord(record, req.auth.user),
    });
  } catch (error) {
    next(error);
  }
}

function saveTlReportData(req, res, next) {
  let transactionStarted = false;
  try {
    const { reportType, reportDate } = req.params;
    if (!validTlReportDate(reportDate)) return res.status(400).json({ error: 'Geçerli bir rapor tarihi gönderin.' });
    const { data, settings, overwrite, expectedSavedAt, expectedVersion } = req.body || {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ error: 'Rapor hücrelerinin kayıt biçimi geçersiz.' });
    }
    const entries = Object.entries(data);
    if (entries.length > 10000 || entries.some(([key, value]) =>
      !/^input\d+$/.test(key) || typeof value !== 'string' || (value !== '' && !/^\d+$/.test(value)))) {
      return res.status(400).json({ error: 'Rapor hücrelerinden biri geçersiz.' });
    }
    if (settings !== undefined && !validTlReportSettings(settings)) {
      return res.status(400).json({ error: 'Rapor satır ayarlarının kayıt biçimi geçersiz.' });
    }
    if (overwrite !== undefined && typeof overwrite !== 'boolean') {
      return res.status(400).json({ error: 'Kayıt güncelleme tercihi geçersiz.' });
    }
    const dataJson = JSON.stringify(data);
    const settingsJson = JSON.stringify(settings || {});
    if (Buffer.byteLength(dataJson + settingsJson, 'utf8') > 2_000_000) {
      return res.status(413).json({ error: 'Rapor kaydı izin verilen boyutu aşıyor.' });
    }

    req.db.run('BEGIN');
    transactionStarted = true;
    const existing = getOne(req.db, `SELECT owner_user_id, owner_username, owner_display_name, saved_at, version
      FROM tl_report_records WHERE report_type = ? AND report_date = ?`, [reportType, reportDate]);
    if (existing && Number(existing.owner_user_id) !== req.auth.user.id) {
      if (overwrite !== true) {
        req.db.run('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          code: 'owner_conflict',
          record: publicTlReportRecord(existing, req.auth.user),
        });
      }
      if (expectedSavedAt !== existing.saved_at || expectedVersion !== Number(existing.version)) {
        req.db.run('ROLLBACK');
        transactionStarted = false;
        return res.status(409).json({
          code: 'record_changed',
          record: publicTlReportRecord(existing, req.auth.user),
        });
      }
    }

    const savedAt = new Date().toISOString();
    const version = existing ? Number(existing.version) + 1 : 1;
    req.db.run(`INSERT INTO tl_report_records
      (report_type, report_date, data_json, settings_json, owner_user_id, owner_username, owner_display_name, saved_at, version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(report_type, report_date) DO UPDATE SET
        data_json = excluded.data_json,
        settings_json = excluded.settings_json,
        owner_user_id = excluded.owner_user_id,
        owner_username = excluded.owner_username,
        owner_display_name = excluded.owner_display_name,
        saved_at = excluded.saved_at,
        version = excluded.version`, [
      reportType, reportDate, dataJson, settingsJson, req.auth.user.id,
      req.auth.user.username, req.auth.user.displayName, savedAt, version,
    ]);
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [
      req.auth.user.id,
      req.auth.user.username,
      'tl_report_record_saved',
      `${reportType}:${reportDate}${existing && Number(existing.owner_user_id) !== req.auth.user.id ? ':overwritten' : ''}`,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.status(existing ? 200 : 201).json({
      saved: true,
      overwritten: Boolean(existing && Number(existing.owner_user_id) !== req.auth.user.id),
      record: {
        username: req.auth.user.username,
        displayName: req.auth.user.displayName,
        savedAt,
        version,
        isMine: true,
      },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        req.db.run('ROLLBACK');
      } catch (rollbackError) {
        console.error('TL rapor kaydı geri alınamadı:', rollbackError);
      }
    }
    next(error);
  }
}

function audit(db, userId, username, event, details = null) {
  run(db, 'INSERT INTO audit_log (user_id, username, event, details) VALUES (?, ?, ?, ?)', [userId, username, event, details]);
  saveDatabase(db, databasePath);
}

function validateUserFields(input, { passwordRequired = false } = {}) {
  const fields = {
    username: typeof input.username === 'string' ? input.username.trim() : '',
    displayName: typeof input.displayName === 'string' ? input.displayName.trim() : '',
    email: typeof input.email === 'string' ? input.email.trim() : '',
    phone: typeof input.phone === 'string' ? input.phone.trim() : '',
    personnelNo: typeof input.personnelNo === 'string' ? input.personnelNo.trim() : '',
    gender: typeof input.gender === 'string' ? input.gender : '',
    signatureAuthority: typeof input.signatureAuthority === 'string' ? input.signatureAuthority : '',
    kSicil: typeof input.kSicil === 'string' ? input.kSicil.trim() : '',
    unit: typeof input.unit === 'string' ? input.unit.trim() : '',
    role: input.role,
    password: typeof input.password === 'string' ? input.password : '',
  };
  if (!/^[\p{L}\p{N}._-]{3,40}$/u.test(fields.username)) return { error: 'Kullanıcı adı 3–40 karakter olmalı; harf, sayı, nokta, tire veya alt çizgi kullanın.' };
  if (!fields.displayName || fields.displayName.length > 100) return { error: 'Ad soyad zorunludur (en fazla 100 karakter).' };
  if (fields.email && (fields.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email))) return { error: 'Geçerli bir e-posta adresi girin.' };
  if (fields.phone.length > 30) return { error: 'Telefon en fazla 30 karakter olabilir.' };
  if (fields.personnelNo.length > 50) return { error: 'Sicil no en fazla 50 karakter olabilir.' };
  if (fields.kSicil.length > 50) return { error: 'K Sicil en fazla 50 karakter olabilir.' };
  if (fields.unit.length > 100) return { error: 'Şube/birim en fazla 100 karakter olabilir.' };
  if (!['', 'Kadın', 'Erkek', 'Belirtmek istemiyorum'].includes(fields.gender)) return { error: 'Cinsiyet seçimi geçersiz.' };
  if (!['', 'A', 'B'].includes(fields.signatureAuthority)) return { error: 'İmza yetkisi A, B veya boş olmalıdır.' };
  if (!roleIds.has(fields.role)) return { error: 'Geçersiz görev/rol.' };
  if ((passwordRequired || fields.password) && (fields.password.length < 12 || fields.password.length > 200)) return { error: 'Parola en az 12 karakter olmalıdır.' };
  return { fields };
}

function loginRateLimited(ip) {
  const now = Date.now();
  const current = (loginAttempts.get(ip) || []).filter((time) => now - time < 15 * 60 * 1000);
  loginAttempts.set(ip, current);
  return current.length >= 10;
}

function isLocalRequest(req) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
}

app.disable('x-powered-by');
const standardJsonParser = express.json({ limit: '5mb' });
const excelImportJsonParser = express.json({ limit: '30mb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && (
    ['/api/excel-import/records', '/api/admin/banka-nhf-exit/import'].includes(req.path)
    || /^\/api\/admin\/banknote-depots\/\d+\/import$/.test(req.path)
  )) {
    return excelImportJsonParser(req, res, next);
  }
  standardJsonParser(req, res, next);
});
app.get('/api/tl-report-data/:reportType/:reportDate', requireUser, requireTlReportPage, getTlReportData);
app.put('/api/tl-report-data/:reportType/:reportDate', requireUser, requireTlReportPage, saveTlReportData);
function getBanknoteDepotLimit(db, depotId, effectiveDate) {
  return getOne(db, `SELECT limit_amount AS limitAmount, max_over_limit_percent AS maxOverLimitPercent,
    effective_from AS effectiveFrom
    FROM banknote_depot_limits
    WHERE depot_id = ? AND effective_from <= ?
    ORDER BY effective_from DESC, id DESC LIMIT 1`, [depotId, effectiveDate]);
}
app.get('/api/corum-banknot/depots', requireUser, requireMenuPath('/corum-banknot'), (req, res) => {
  const depots = getAll(req.db, `SELECT id, code, name FROM banknote_depots
    WHERE active = 1 ORDER BY name COLLATE NOCASE, id`);
  res.json({ depots });
});
app.get('/api/corum-banknot/report', requireUser, requireMenuPath('/corum-banknot'), (req, res) => {
  const depotId = Number(req.query.depotId);
  const reportDate = typeof req.query.date === 'string' ? req.query.date : '';
  if (!Number.isInteger(depotId) || !validDateParts(
    Number(reportDate.slice(0, 4)), Number(reportDate.slice(5, 7)), Number(reportDate.slice(8, 10)),
  ) || !/^\d{4}-\d{2}-\d{2}$/.test(reportDate)) {
    return res.status(400).json({ error: 'Depo ve geçerli bir rapor tarihi seçin.' });
  }
  const depot = getOne(req.db, 'SELECT id, code, name FROM banknote_depots WHERE id = ? AND active = 1', [depotId]);
  if (!depot) return res.status(404).json({ error: 'Etkin depo bulunamadı.' });
  const year = reportDate.slice(0, 4);
  const records = getAll(req.db, `SELECT report_date AS reportDate, source_row AS sourceRow,
    source_sheet AS sourceSheet, daily_tediye AS dailyTediye,
    daily_tahsilat AS dailyTahsilat, inbound_group AS inboundGroup, outbound_group AS outboundGroup,
    clean_opening AS cleanOpening, clean_paid AS cleanPaid, clean_closing AS cleanClosing,
    dirty_received AS dirtyReceived, dirty_paid AS dirtyPaid, dirty_closing AS dirtyClosing,
    total_stock AS totalStock, depot_limit_amount AS depotLimitAmount, remaining_limit AS remainingLimit
    FROM banknote_daily_records
    WHERE depot_id = ? AND report_date BETWEEN ? AND ?
    ORDER BY report_date, source_row, id`, [depotId, `${year}-01-01`, `${year}-12-31`]);
  const selectedRecords = records.filter((record) => record.reportDate === reportDate);
  res.json({
    depot,
    selectedDate: reportDate,
    limit: getBanknoteDepotLimit(req.db, depotId, reportDate),
    records,
    selectedRecords,
    selectedRecord: selectedRecords[selectedRecords.length - 1] || null,
  });
});
app.get('/api/corum-banknot/depot/:id/profile', requireUser, requireMenuPath('/corum-banknot'), (req, res) => {
  if (!['admin', 'banknot_deposu_gorevlisi'].includes(req.auth.user.role)) {
    return res.status(403).json({ error: 'Depo iletişim ve envanter bilgileri yalnızca yetkili rollere açıktır.' });
  }
  const depotId = Number(req.params.id);
  if (!Number.isInteger(depotId)) return res.status(400).json({ error: 'Depo kimliği geçersiz.' });
  const depot = getOne(req.db, `SELECT id, code, name, address, phone
    FROM banknote_depots WHERE id = ? AND active = 1`, [depotId]);
  if (!depot) return res.status(404).json({ error: 'Etkin depo bulunamadı.' });
  const personnel = getAll(req.db, `SELECT p.id, p.ad AS firstName, p.soyad AS lastName,
    p.cep_tel AS mobilePhone, p.pozisyon AS position, dp.role_title AS roleTitle
    FROM banknote_depot_personnel dp
    JOIN personnel_records p ON p.id = dp.personnel_id
    WHERE dp.depot_id = ? AND p.active = 1
    ORDER BY dp.sort_order, p.soyad COLLATE NOCASE, p.ad COLLATE NOCASE`, [depotId]);
  const assets = getAll(req.db, `SELECT id, asset_tag AS assetTag, name, category, description,
    serial_no AS serialNo, location
    FROM banknote_depot_assets WHERE depot_id = ? AND active = 1
    ORDER BY category COLLATE NOCASE, name COLLATE NOCASE, id`, [depotId]);
  res.json({ depot, personnel, assets });
});
app.use('/tediye', express.static(path.join(__dirname, 'tediye')));
app.use('/vendor/exceljs', express.static(path.join(__dirname, 'node_modules', 'exceljs', 'dist')));
app.use('/vendor/html2canvas', express.static(path.join(__dirname, 'node_modules', 'html2canvas', 'dist')));
app.use('/menu_icon', express.static(path.join(__dirname, 'menu_icon')));
app.use('/icons', express.static(path.join(__dirname, 'bootstrap-icons-1.13.2')));
app.get('/icons/bootstrap-icons.min.css', (_req, res) => res.sendFile(path.join(__dirname, 'bootstrap-icons-1.13.2', 'bootstrap-icons.min.css')));
app.get('/icons/bootstrap-icons.css', (_req, res) => res.sendFile(path.join(__dirname, 'bootstrap-icons-1.13.2', 'bootstrap-icons.css')));
app.get('/icons/fonts/bootstrap-icons.woff', (_req, res) => res.sendFile(path.join(__dirname, 'bootstrap-icons-1.13.2', 'fonts', 'bootstrap-icons.woff')));
app.get('/icons/fonts/bootstrap-icons.woff2', (_req, res) => res.sendFile(path.join(__dirname, 'bootstrap-icons-1.13.2', 'fonts', 'bootstrap-icons.woff2')));

app.get('/api/health', async (_req, res, next) => {
  try {
    await databaseReady;
    res.json({ ok: true, database: 'connected' });
  } catch (error) { next(error); }
});

app.get('/api/admin/database-status', requireUser, requireAdmin, (req, res, next) => {
  try {
    const fileStat = fs.statSync(databasePath);
    const databaseFiles = fs.readdirSync(path.dirname(databasePath), { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.(?:sqlite|sqlite3|db)$/i.test(entry.name))
      .map((entry) => {
        const currentPath = path.join(path.dirname(databasePath), entry.name);
        const stat = fs.statSync(currentPath);
        return { name: entry.name, relativePath: `data/${entry.name}`, sizeBytes: stat.size, updatedAt: stat.mtime.toISOString(), active: currentPath === databasePath };
      });
    const tables = getAll(req.db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .map(({ name }) => {
        const quotedName = `"${name.replace(/"/g, '""')}"`;
        const columns = getAll(req.db, `PRAGMA table_info(${quotedName})`).map((column) => ({
          name: column.name,
          type: column.type || 'Belirtilmemiş',
          required: Boolean(column.notnull),
          primaryKey: Boolean(column.pk),
        }));
        const recordCount = Number(getOne(req.db, `SELECT COUNT(*) AS count FROM ${quotedName}`).count) || 0;
        return { name, recordCount, columns };
      });
    const recordCount = tables.reduce((sum, table) => sum + table.recordCount, 0);
    const integrity = getOne(req.db, 'PRAGMA quick_check')?.quick_check || 'bilinmiyor';
    const getDefinitions = getAll(req.db, `SELECT d.id, d.name, d.dataset_key AS datasetKey,
        d.request_url AS requestUrl, d.active,
        (SELECT COUNT(*) FROM get_request_records r WHERE r.definition_id = d.id) AS recordCount,
        (SELECT COUNT(*) FROM get_request_fields f WHERE f.definition_id = d.id AND f.active = 1) AS fieldCount,
        (SELECT COUNT(*) FROM get_request_parameters p WHERE p.definition_id = d.id AND p.active = 1) AS parameterCount,
        (SELECT COUNT(*) FROM get_request_payloads p WHERE p.definition_id = d.id AND p.active = 1) AS payloadCount,
        (SELECT COUNT(*) FROM get_request_rows gr JOIN get_request_records r ON r.id = gr.record_id WHERE r.definition_id = d.id) AS rowCount,
        (SELECT MAX(r.record_date) FROM get_request_records r WHERE r.definition_id = d.id) AS latestRecordDate
      FROM get_request_definitions d ORDER BY d.id`).map((definition) => ({
      ...definition,
      active: Boolean(definition.active),
      recordCount: Number(definition.recordCount) || 0,
      fieldCount: Number(definition.fieldCount) || 0,
      parameterCount: Number(definition.parameterCount) || 0,
      payloadCount: Number(definition.payloadCount) || 0,
      rowCount: Number(definition.rowCount) || 0,
    }));
    const getRecords = getAll(req.db, `SELECT r.id, r.definition_id AS definitionId,
        r.dataset_key AS datasetKey, r.record_date AS recordDate,
        r.created_by_username AS createdByUsername, r.created_at AS createdAt,
        d.name AS definitionName,
        (SELECT COUNT(*) FROM get_request_rows gr WHERE gr.record_id = r.id) AS rowCount,
        (SELECT COUNT(*) FROM get_request_items gi WHERE gi.request_id = r.id) AS legacyItemCount
      FROM get_request_records r
      LEFT JOIN get_request_definitions d ON d.id = r.definition_id
      WHERE r.definition_id IS NOT NULL
      ORDER BY r.id DESC LIMIT 50`).map((record) => ({
      ...record,
      recordType: record.definitionId ? 'generic' : 'legacy',
      rowCount: Number(record.rowCount) || 0,
      legacyItemCount: Number(record.legacyItemCount) || 0,
    }));
    res.json({
      engine: 'SQLite',
      database: { name: path.basename(databasePath), relativePath: path.relative(__dirname, databasePath).replace(/\\/g, '/'), sizeBytes: fileStat.size, updatedAt: fileStat.mtime.toISOString(), tableCount: tables.length, recordCount, integrity },
      databaseFiles,
      tables,
      getStorage: {
        definitions: getDefinitions,
        records: getRecords,
        totalDefinitions: getDefinitions.length,
        totalRecords: getRecords.length,
      },
    });
  } catch (error) { next(error); }
});

app.get('/login', (_req, res) => res.sendFile(path.join(__dirname, 'login.html')));
app.get('/logo/logo.png', (_req, res) => res.sendFile(path.join(__dirname, 'logo', 'logo.png')));
app.get('/shared-date-picker.js', (_req, res) => res.sendFile(path.join(__dirname, 'shared-date-picker.js')));
app.get('/getistegi', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/getistegi/:slug', requirePageUser, (req, res) => {
  const definition = getOne(req.db, 'SELECT id FROM get_request_definitions WHERE page_path = ? AND active = 1', [req.path]);
  if (!definition) return res.sendStatus(404);
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/getistegi-content', requirePageUser, (req, res) => {
  const pagePath = typeof req.query.pagePath === 'string' ? req.query.pagePath : '';
  if (pagePath && !getOne(req.db, 'SELECT id FROM get_request_definitions WHERE page_path = ? AND active = 1', [pagePath])) {
    return res.sendStatus(404);
  }
  res.sendFile(path.join(__dirname, 'getistegi.html'));
});
app.get('/excel-veri-ekle', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/excel-veri-ekle-content', requirePageUser, (_req, res) => {
  res.sendFile(path.join(__dirname, 'excel-veri-ekle.html'));
});
app.get('/tl-giris-raporu', requirePageUser, requireMenuPath('/tl-giris-raporu'), (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/tl-giris-raporu-content', requirePageUser, requireMenuPath('/tl-giris-raporu'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'tl-giris-raporu.html'));
});
app.get('/tl-cikis-raporu', requirePageUser, requireMenuPath('/tl-cikis-raporu'), (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/tl-cikis-raporu-content', requirePageUser, requireMenuPath('/tl-cikis-raporu'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'tl-cikis-raporu.html'));
});
app.get('/corum-banknot', requirePageUser, requireMenuPath('/corum-banknot'), (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/corum-banknot-content', requirePageUser, requireMenuPath('/corum-banknot'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'corum-banknot.html'));
});
app.get('/tl-giris-raporu-template.xlsx', requirePageUser, requireMenuPath('/tl-giris-raporu'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'tl-giris-raporu-template.xlsx'));
});
app.get('/tl-cikis-raporu-template.xlsx', requirePageUser, requireMenuPath('/tl-cikis-raporu'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'tl-cikis-raporu-template.xlsx'));
});
async function sendTlReportPdf(req, res, next) {
  const html = req.body?.html;
  if (typeof html !== 'string' || !html.trim() || html.length > 2_000_000) {
    return res.status(400).json({ error: 'PDF için yazdırma görünümü geçersiz.' });
  }

  let context;
  try {
    const browser = await getReportPdfBrowser();
    context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    await page.emulateMedia({ media: 'print' });
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    res.type('application/pdf').send(pdf);
  } catch (error) {
    next(error);
  } finally {
    await context?.close();
  }
}
app.post('/api/tl-giris-raporu/pdf', requireUser, requireMenuPath('/tl-giris-raporu'), sendTlReportPdf);
app.post('/api/tl-cikis-raporu/pdf', requireUser, requireMenuPath('/tl-cikis-raporu'), sendTlReportPdf);
app.get('/sayilmamiskapekleme', requirePageUser, requireMenuPath('/sayilmamiskapekleme'), (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/sayilmamiskapekleme-content', requirePageUser, requireMenuPath('/sayilmamiskapekleme'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'sayilmamiskapekleme.html'));
});
app.get('/obim_fark_imha_defter', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/obim-content', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'obim.html')));
app.get('/obim_fark_tablosu', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/obim-fark-tablosu-content', requirePageUser, (_req, res) => {
  res.sendFile(path.join(__dirname, 'obim-fark-tablosu.html'));
});
app.get('/bankalar-tediye', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/bankalar-tediye-content', requirePageUser, (_req, res) => {
  res.sendFile(path.join(__dirname, 'tediye', 'tahsilattediyeApi.html'));
});
app.get('/api/excel-import/summary', requireUser, (req, res, next) => {
  try {
    const stats = new Map(getAll(req.db, `SELECT dataset_key AS datasetKey, COUNT(*) AS recordCount,
        COALESCE(SUM(row_count), 0) AS rowCount, MAX(record_date) AS latestRecordDate
      FROM excel_import_records GROUP BY dataset_key`).map((item) => [item.datasetKey, item]));
    const datasets = EXCEL_IMPORT_DATASETS.map((dataset) => {
      const item = stats.get(dataset.key);
      return {
        ...dataset,
        recordCount: Number(item?.recordCount || 0),
        rowCount: Number(item?.rowCount || 0),
        latestRecordDate: item?.latestRecordDate || '',
      };
    });
    const records = getAll(req.db, `SELECT id, dataset_key AS datasetKey, file_name AS fileName,
        sheet_name AS sheetName, record_date AS recordDate, row_count AS rowCount,
        created_by_username AS createdByUsername, created_at AS createdAt,
        COALESCE((SELECT GROUP_CONCAT(b.business_date, ', ')
          FROM excel_import_business_dates b WHERE b.record_id = r.id), '') AS businessDates
      FROM excel_import_records r ORDER BY id DESC LIMIT 100`);
    res.json({ datasets, records });
  } catch (error) { next(error); }
});
app.delete('/api/excel-import/records/:id', requireUser, (req, res, next) => {
  let transactionStarted = false;
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: 'Excel aktarım kaydı geçersiz.' });

    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    const record = getOne(req.db, `SELECT dataset_key AS datasetKey, record_date AS recordDate, row_count AS rowCount
      FROM excel_import_records WHERE id = ?`, [id]);
    if (!record) {
      req.db.run('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Excel aktarım kaydı bulunamadı.' });
    }

    req.db.run('DELETE FROM excel_import_records WHERE id = ?', [id]);
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [
      req.auth.user.id, req.auth.user.username, 'excel_import_deleted',
      `${record.datasetKey}:${record.recordDate}:${record.rowCount} satır`,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, message: `${record.recordDate} tarihli ${record.rowCount} satırlık Excel aktarımı silindi.` });
  } catch (error) {
    if (!transactionStarted) return next(error);
    try {
      req.db.run('ROLLBACK');
      next(error);
    } catch (rollbackError) {
      next(new AggregateError([error, rollbackError], 'Excel aktarımı silinemedi ve işlem geri alınamadı.'));
    }
  }
});
app.get('/api/sube-grup/grup-hareketleri', requireUser, requireMenuPath('/sube-grup'), (req, res, next) => {
  try {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    const validIsoDate = (value) => {
      const parts = value.split('-').map(Number);
      return parts.length === 3 && validDateParts(...parts) === value;
    };
    if (!validIsoDate(startDate) || !validIsoDate(endDate) ||
        startDate < '2020-01-01' || endDate > '2031-12-31' || startDate > endDate) {
      return res.status(400).json({ error: '2020-2031 arasında geçerli bir tarih aralığı seçin.' });
    }

    const rawPage = req.query.page;
    if (rawPage !== undefined && (typeof rawPage !== 'string' || !/^\d+$/.test(rawPage))) {
      return res.status(400).json({ error: 'Geçerli bir sayfa numarası seçin.' });
    }
    const requestedPage = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isSafeInteger(requestedPage) || requestedPage < 1) {
      return res.status(400).json({ error: 'Geçerli bir sayfa numarası seçin.' });
    }
    if (req.query.locationType !== undefined && typeof req.query.locationType !== 'string') {
      return res.status(400).json({ error: 'Geçerli bir lokasyon türü seçin.' });
    }
    const selectedLocationType = typeof req.query.locationType === 'string'
      ? req.query.locationType.trim()
      : '';
    const normalizeLocationType = (value) =>
      String(value ?? '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
    const normalizedSelectedLocationType = normalizeLocationType(selectedLocationType);

    const datasetKey = 'grup-hareketleri';
    const pageSize = 100;
    const groupingColumnNames = [
      'TARIH',
      'KAYNAK_LOKASYON_TUR',
      'KAYNAK_LOKASYON_BAGLI_BIRIM',
      'HEDEF_LOKASYON',
      'HEDEF_LOKASYON_TUR',
      'HEDEF_LOKASYON_BAGLI_BIRIM',
    ];
    const record = getOne(req.db, `SELECT headers_json AS headersJson
      FROM excel_import_records
      WHERE dataset_key = ?
      ORDER BY id DESC
      LIMIT 1`, [datasetKey]);
    const sourceHeaders = record ? JSON.parse(record.headersJson) : [];
    const groupingHeaders = groupingColumnNames.map((name) =>
      sourceHeaders.find((header) => normalizeExcelHeader(header) === normalizeExcelHeader(name)));
    const missingHeaders = groupingColumnNames.filter((name, index) => !groupingHeaders[index]);
    if (record && missingHeaders.length) {
      return res.status(409).json({
        error: `Grup Hareketleri Excel dosyasında gerekli sütunlar bulunamadı: ${missingHeaders.join(', ')}.`,
      });
    }
    const businessDateHeader = groupingHeaders[0];
    const locationHeaders = groupingHeaders.slice(1);
    const sourceLocationTypeHeader = groupingHeaders[1];
    const targetLocationTypeHeader = groupingHeaders[4];
    const amountHeader = sourceHeaders.find((header) =>
      ['toplamharekettutar', 'harekettutar'].includes(normalizeExcelHeader(header)));
    if (record && !amountHeader) {
      return res.status(409).json({
        error: 'Grup Hareketleri Excel dosyasında Toplam HAREKET_TUTAR sütunu bulunamadı.',
      });
    }
    const denominationValueHeader = sourceHeaders.find((header) =>
      normalizeExcelHeader(header) === normalizeExcelHeader('KUPUR_DEGER'));
    const denominationQuantityHeader = sourceHeaders.find((header) =>
      normalizeExcelHeader(header) === normalizeExcelHeader('KUPUR_ADET'));
    const missingDenominationHeaders = [
      ['KUPUR_DEGER', denominationValueHeader],
      ['KUPUR_ADET', denominationQuantityHeader],
    ].filter(([, header]) => !header).map(([name]) => name);
    if (record && missingDenominationHeaders.length) {
      return res.status(409).json({
        error: `Kupür dağılımı için gerekli sütunlar bulunamadı: ${missingDenominationHeaders.join(', ')}.`,
      });
    }
    const parseMovementAmount = (value) => {
      if (typeof value === 'number') return Number.isFinite(value) ? value : null;
      const text = String(value ?? '').trim().replace(/[\s\u00a0₺]/g, '');
      if (!text) return 0;
      const commaIndex = text.lastIndexOf(',');
      const dotIndex = text.lastIndexOf('.');
      let normalized = text;
      if (commaIndex >= 0 && dotIndex >= 0) {
        normalized = commaIndex > dotIndex
          ? text.replace(/\./g, '').replace(',', '.')
          : text.replace(/,/g, '');
      } else if (commaIndex >= 0) {
        normalized = text.slice(commaIndex + 1).length <= 2
          ? text.replace(',', '.')
          : text.replace(/,/g, '');
      } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(text)) {
        normalized = text.replace(/\./g, '');
      }
      const amount = Number(normalized);
      return Number.isFinite(amount) ? amount : null;
    };

    const importedRows = getAll(req.db, `SELECT i.id AS recordId, i.record_date AS recordDate,
        r.row_json AS rowJson
      FROM excel_import_rows r
      JOIN excel_import_records i ON i.id = r.record_id
      WHERE i.dataset_key = ?
      ORDER BY i.record_date DESC, i.id DESC, r.row_index`, [datasetKey]);
    const groupsByKey = new Map();
    const matchingRecords = new Set();
    const matchingDates = [];
    const locationTypeOptionsByKey = new Map();
    let invalidDateRows = 0;
    let totalDenominationRows = 0;
    for (const item of importedRows) {
      const sourceValues = JSON.parse(item.rowJson);
      [sourceValues[sourceLocationTypeHeader], sourceValues[targetLocationTypeHeader]].forEach((value) => {
        const label = String(value ?? '').trim().replace(/\s+/g, ' ');
        const key = normalizeLocationType(label);
        if (key && !locationTypeOptionsByKey.has(key)) locationTypeOptionsByKey.set(key, label);
      });
      const businessDate = parseExcelBusinessDate(sourceValues[businessDateHeader]);
      if (!businessDate) {
        invalidDateRows += 1;
        continue;
      }
      if (businessDate < startDate || businessDate > endDate) continue;
      if (normalizedSelectedLocationType &&
          normalizeLocationType(sourceValues[sourceLocationTypeHeader]) !== normalizedSelectedLocationType &&
          normalizeLocationType(sourceValues[targetLocationTypeHeader]) !== normalizedSelectedLocationType) continue;
      const amount = parseMovementAmount(sourceValues[amountHeader]);
      if (amount === null) {
        return res.status(409).json({
          error: `Grup Hareketleri Excel dosyasında ${amountHeader} sütununda geçersiz tutar bulundu.`,
        });
      }
      const denomination = parseMovementAmount(sourceValues[denominationValueHeader]);
      const quantity = parseMovementAmount(sourceValues[denominationQuantityHeader]);
      if (denomination === null || quantity === null ||
          !Number.isInteger(denomination) || denomination <= 0 ||
          !Number.isInteger(quantity) || quantity <= 0) {
        return res.status(409).json({
          error: 'Grup Hareketleri Excel dosyasında geçersiz KUPUR_DEGER veya KUPUR_ADET bulundu.',
        });
      }
      const groupKey = createMovementGroupKey(businessDate, sourceValues, locationHeaders);
      const group = groupsByKey.get(groupKey);
      if (group) {
        group.denominationRowCount += 1;
        group.totalAmount += amount;
        const denominationTotals = group.denominationBreakdown.get(denomination) || {
          quantity: 0,
          totalAmount: 0,
        };
        denominationTotals.quantity += quantity;
        denominationTotals.totalAmount += amount;
        group.denominationBreakdown.set(denomination, denominationTotals);
      } else {
        const values = Object.fromEntries(groupingHeaders.map((header, index) => [
          header,
          index === 0 ? businessDate : (sourceValues[header] ?? ''),
        ]));
        groupsByKey.set(groupKey, {
          values,
          denominationRowCount: 1,
          totalAmount: amount,
          denominationBreakdown: new Map([[
            denomination,
            { quantity, totalAmount: amount },
          ]]),
        });
      }
      matchingRecords.add(item.recordId);
      matchingDates.push(businessDate);
      totalDenominationRows += 1;
    }

    if (normalizedSelectedLocationType && !locationTypeOptionsByKey.has(normalizedSelectedLocationType)) {
      return res.status(400).json({ error: 'Seçilen lokasyon türü geçerli değil.' });
    }
    const locationTypeOptions = Array.from(locationTypeOptionsByKey.values())
      .sort((left, right) => left.localeCompare(right, 'tr'));
    const groupAnnotations = new Map(getAll(req.db, `SELECT group_key AS groupKey, group_number AS groupNumber
      FROM movement_group_annotations`).map((annotation) => [annotation.groupKey, annotation.groupNumber]));
    const groupLeaders = new Map(getAll(req.db, `SELECT gp.group_key AS groupKey,
        GROUP_CONCAT(COALESCE(NULLIF(TRIM(p.ad || ' ' || p.soyad), ''), gp.full_name), ', ') AS groupLeader
      FROM movement_group_people gp
      LEFT JOIN personnel_records p ON p.id = gp.personnel_id
      WHERE gp.role = 'committee_chair'
      GROUP BY gp.group_key`).map((item) => [item.groupKey, item.groupLeader || '']));
    const matchingGroups = Array.from(groupsByKey.entries()).map(([groupKey, group]) => {
      const groupYear = String(group.values[businessDateHeader]).slice(0, 4);
      return {
        groupKey,
        groupYear,
        groupNumber: addMovementGroupYear(groupAnnotations.get(groupKey), groupYear),
        groupLeader: groupLeaders.get(groupKey) || '',
        values: group.values,
        denominationRowCount: group.denominationRowCount,
        totalAmount: group.totalAmount,
        denominationBreakdown: Array.from(group.denominationBreakdown.entries())
          .map(([denomination, totals]) => ({
            denomination,
            quantity: totals.quantity,
            totalAmount: totals.totalAmount,
          }))
          .sort((left, right) => right.denomination - left.denomination),
      };
    });
    const totalRows = matchingGroups.length;
    const totalRecords = matchingRecords.size;
    const pageCount = Math.max(1, Math.ceil(totalRows / pageSize));
    const page = Math.min(requestedPage, pageCount);
    const rows = matchingGroups.slice((page - 1) * pageSize, page * pageSize);
    const availableRange = matchingDates.length
      ? {
          startDate: matchingDates.reduce((earliest, value) => value < earliest ? value : earliest),
          endDate: matchingDates.reduce((latest, value) => value > latest ? value : latest),
        }
      : { startDate: '', endDate: '' };

    res.json({
      headers: groupingHeaders.filter(Boolean),
      businessDateHeader: businessDateHeader || '',
      isAdmin: req.auth.user.role === 'admin',
      rows,
      totalRows,
      totalRecords,
      totalDenominationRows,
      invalidDateRows,
      locationTypeOptions,
      page,
      pageSize,
      pageCount,
      availableRange,
    });
  } catch (error) { next(error); }
});
app.patch('/api/sube-grup/grup-hareketleri/group-number', requireUser, requireAdmin, (req, res, next) => {
  try {
    const groupKey = typeof req.body?.groupKey === 'string' ? req.body.groupKey : '';
    const enteredGroupNumber = typeof req.body?.groupNumber === 'string' ? req.body.groupNumber.trim() : null;
    if (!groupKey || groupKey.length > 5000 || enteredGroupNumber === null ||
        enteredGroupNumber.length > 80 || /[\u0000-\u001f\u007f]/.test(enteredGroupNumber)) {
      return res.status(400).json({ error: 'Geçerli bir grup numarası girin (en fazla 80 karakter).' });
    }

    const movementGroup = findImportedMovementGroup(req.db, groupKey);
    if (movementGroup.error) return res.status(movementGroup.status).json({ error: movementGroup.error });
    const groupYear = movementGroup.groupYear;
    const prefixedYear = enteredGroupNumber.match(/^(\d{4})\/(.*)$/);
    if (prefixedYear && !prefixedYear[2]) {
      return res.status(400).json({ error: 'Yıl bilgisinden sonra grup numarası da girin.' });
    }
    if (prefixedYear && prefixedYear[1] !== groupYear) {
      return res.status(400).json({ error: `Grup numarasının yılı hareket tarihinin yılıyla eşleşmeli (${groupYear}).` });
    }
    const groupNumber = addMovementGroupYear(enteredGroupNumber, groupYear);
    if (groupNumber.length > 80) {
      return res.status(400).json({ error: 'Yıl eklendikten sonra grup numarası en fazla 80 karakter olabilir.' });
    }

    const previous = getOne(req.db, `SELECT group_number AS groupNumber
      FROM movement_group_annotations WHERE group_key = ?`, [groupKey])?.groupNumber || '';
    if (groupNumber) {
      req.db.run(`INSERT INTO movement_group_annotations
        (group_key, group_number, updated_by_user_id, updated_by_username, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(group_key) DO UPDATE SET
          group_number = excluded.group_number,
          updated_by_user_id = excluded.updated_by_user_id,
          updated_by_username = excluded.updated_by_username,
          updated_at = CURRENT_TIMESTAMP`,
      [groupKey, groupNumber, req.auth.user.id, req.auth.user.username]);
    } else {
      req.db.run('DELETE FROM movement_group_annotations WHERE group_key = ?', [groupKey]);
    }
    audit(req.db, req.auth.user.id, req.auth.user.username, 'sube_grup_number_updated',
      JSON.stringify({ groupKey, previous, groupNumber }));
    res.json({ groupNumber });
  } catch (error) { next(error); }
});
app.get('/api/sube-grup/grup-hareketleri/details', requireUser, requireMenuPath('/sube-grup'), (req, res, next) => {
  try {
    const groupKey = typeof req.query.groupKey === 'string' ? req.query.groupKey : '';
    if (!groupKey || groupKey.length > 5000) {
      return res.status(400).json({ error: 'Geçerli grup kaydı seçilmedi.' });
    }
    const movementGroup = findImportedMovementGroup(req.db, groupKey);
    if (movementGroup.error) return res.status(movementGroup.status).json({ error: movementGroup.error });
    const people = getAll(req.db, `SELECT gp.role, gp.personnel_id AS personnelId,
        COALESCE(NULLIF(TRIM(p.ad || ' ' || p.soyad), ''), gp.full_name) AS fullName, gp.side
      FROM movement_group_people gp
      LEFT JOIN personnel_records p ON p.id = gp.personnel_id
      WHERE gp.group_key = ? ORDER BY gp.sort_order, gp.id`, [groupKey]);
    const transports = getAll(req.db, `SELECT transport_type AS transportType, details, side
      FROM movement_group_transport WHERE group_key = ? ORDER BY sort_order, id`, [groupKey]);
    const isAdmin = req.auth.user.role === 'admin';
    const personnelOptions = isAdmin
      ? getAll(req.db, `SELECT id, TRIM(ad || ' ' || soyad) AS fullName, sicil, unvan, birim, active
        FROM personnel_records
        WHERE active = 1 OR id IN (
          SELECT personnel_id FROM movement_group_people WHERE group_key = ? AND personnel_id IS NOT NULL
        )
        ORDER BY CASE WHEN active = 1 THEN 0 ELSE 1 END, soyad COLLATE NOCASE, ad COLLATE NOCASE`, [groupKey])
      : [];
    res.json({
      people,
      transports,
      groupYear: movementGroup.groupYear,
      isAdmin,
      personnelOptions,
    });
  } catch (error) { next(error); }
});
app.put('/api/sube-grup/grup-hareketleri/details', requireUser, requireAdmin, (req, res, next) => {
  let transactionOpen = false;
  try {
    const groupKey = typeof req.body?.groupKey === 'string' ? req.body.groupKey : '';
    const counterpartGroupKeyInput = req.body?.counterpartGroupKey;
    if (counterpartGroupKeyInput !== undefined &&
        (typeof counterpartGroupKeyInput !== 'string' || counterpartGroupKeyInput.length > 5000)) {
      return res.status(400).json({ error: 'Karşılıklı grup seçimi geçersiz.' });
    }
    const counterpartGroupKey = counterpartGroupKeyInput || '';
    const peopleInput = req.body?.people;
    const transportsInput = req.body?.transports;
    if (!groupKey || groupKey.length > 5000 || counterpartGroupKey.length > 5000 ||
        !Array.isArray(peopleInput) || peopleInput.length > 50 ||
        !Array.isArray(transportsInput) || transportsInput.length > 50) {
      return res.status(400).json({ error: 'Grup detaylarını kontrol edip yeniden deneyin.' });
    }
    const movementGroup = findImportedMovementGroup(req.db, groupKey);
    if (movementGroup.error) return res.status(movementGroup.status).json({ error: movementGroup.error });
    let counterpartGroup = null;
    if (counterpartGroupKey) {
      if (counterpartGroupKey === groupKey) {
        return res.status(400).json({ error: 'Karşılıklı grup, düzenlenen grupla aynı olamaz.' });
      }
      counterpartGroup = findImportedMovementGroup(req.db, counterpartGroupKey);
      if (counterpartGroup.error) {
        return res.status(counterpartGroup.status).json({ error: counterpartGroup.error });
      }
      if (!areReciprocalMovementGroups(movementGroup, counterpartGroup)) {
        return res.status(400).json({ error: 'Seçilen kayıt karşılıklı grup olarak doğrulanamadı.' });
      }
    }
    const validRoles = new Set(['committee_chair', 'committee_member', 'security', 'driver', 'aircraft_crew']);
    const validTransportTypes = new Set(['armored_vehicle', 'escort_vehicle', 'police_escort', 'aircraft', 'nhf']);
    const validSides = new Set(['ankara', 'counterparty']);
    const people = [];
    for (const item of peopleInput) {
      const role = typeof item?.role === 'string' ? item.role : '';
      const side = typeof item?.side === 'string' ? item.side : '';
      if (!validRoles.has(role) || !validSides.has(side)) {
        return res.status(400).json({ error: 'Kişi türü veya bağlı olduğu taraf geçersiz.' });
      }
      const personnelId = Number(item?.personnelId);
      if (Number.isSafeInteger(personnelId) && personnelId > 0) {
        const personnel = getOne(req.db, `SELECT id, ad, soyad
          FROM personnel_records
          WHERE id = ? AND (
            active = 1 OR EXISTS (
              SELECT 1 FROM movement_group_people
              WHERE group_key = ? AND personnel_id = ?
            )
          )`, [personnelId, groupKey, personnelId]);
        if (!personnel) {
          return res.status(400).json({ error: 'Seçilen personel listede etkin değil veya bulunamadı.' });
        }
        people.push({
          personnelId,
          role,
          fullName: `${personnel.ad} ${personnel.soyad}`.trim(),
          side,
        });
        continue;
      }
      const legacyName = typeof item?.legacyName === 'string' ? item.legacyName.trim() : '';
      const legacyRecord = legacyName
        ? getOne(req.db, `SELECT id FROM movement_group_people
          WHERE group_key = ? AND personnel_id IS NULL AND full_name = ?`,
        [groupKey, legacyName])
        : null;
      if (!legacyRecord) {
        return res.status(400).json({ error: 'Her görevli için personel listesinden seçim yapın.' });
      }
      people.push({ personnelId: null, role, fullName: legacyName, side });
    }
    const transports = [];
    for (const item of transportsInput) {
      const transportType = typeof item?.transportType === 'string' ? item.transportType : '';
      const details = typeof item?.details === 'string' ? item.details.trim() : '';
      const side = typeof item?.side === 'string' ? item.side : '';
      if (!validTransportTypes.has(transportType) || !validSides.has(side) || details.length > 120 ||
          /[\u0000-\u001f\u007f]/.test(details)) {
        return res.status(400).json({ error: 'Araç türü, açıklaması veya bağlı olduğu taraf geçersiz.' });
      }
      transports.push({ transportType, details, side });
    }
    req.db.run('BEGIN');
    transactionOpen = true;
    const groupKeys = counterpartGroupKey ? [groupKey, counterpartGroupKey] : [groupKey];
    groupKeys.forEach((targetGroupKey) => {
      req.db.run('DELETE FROM movement_group_people WHERE group_key = ?', [targetGroupKey]);
      req.db.run('DELETE FROM movement_group_transport WHERE group_key = ?', [targetGroupKey]);
      people.forEach((person, sortOrder) => {
        req.db.run(`INSERT INTO movement_group_people
          (group_key, personnel_id, role, full_name, side, sort_order, updated_by_user_id)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [targetGroupKey, person.personnelId, person.role, person.fullName, person.side, sortOrder, req.auth.user.id]);
      });
      transports.forEach((transport, sortOrder) => {
        req.db.run(`INSERT INTO movement_group_transport
          (group_key, transport_type, details, side, sort_order, updated_by_user_id)
          VALUES (?, ?, ?, ?, ?, ?)`,
        [targetGroupKey, transport.transportType, transport.details, transport.side, sortOrder, req.auth.user.id]);
      });
    });
    req.db.run('COMMIT');
    transactionOpen = false;
    audit(req.db, req.auth.user.id, req.auth.user.username, 'sube_grup_details_updated',
      JSON.stringify({
        groupKey,
        counterpartGroupKey: counterpartGroupKey || null,
        peopleCount: people.length,
        transportCount: transports.length,
      }));
    res.json({ people, transports, copiedToCounterpart: Boolean(counterpartGroup) });
  } catch (error) {
    if (transactionOpen) {
      try { req.db.run('ROLLBACK'); } catch (rollbackError) {
        console.error('Grup detayları geri alma hatası:', rollbackError);
      }
    }
    next(error);
  }
});
app.get('/api/excel-import/delivery-irregularities/analysis', requireUser, (req, res, next) => {
  try {
    const datasetKey = deliveryIrregularitiesDataset.key;
    const availableRange = getOne(req.db, `SELECT MIN(business_date) AS startDate, MAX(business_date) AS endDate
      FROM excel_import_business_dates WHERE dataset_key = ?`, [datasetKey]);
    const databaseRowCount = Number(getOne(req.db, `SELECT COUNT(*) AS rowCount
      FROM excel_import_rows r
      JOIN excel_import_records i ON i.id = r.record_id
      WHERE i.dataset_key = ?`, [datasetKey])?.rowCount || 0);
    const databaseStats = {
      startDate: availableRange?.startDate || '',
      endDate: availableRange?.endDate || '',
      rowCount: databaseRowCount,
    };
    const queryStart = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const queryEnd = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    if (Boolean(queryStart) !== Boolean(queryEnd)) {
      return res.status(400).json({ error: 'Başlangıç ve bitiş tarihlerini birlikte seçin.' });
    }

    const startDate = queryStart || availableRange?.startDate || '';
    const endDate = queryEnd || availableRange?.endDate || '';
    if (startDate && (validDateParts(...startDate.split('-').map(Number)) !== startDate ||
        validDateParts(...endDate.split('-').map(Number)) !== endDate)) {
      return res.status(400).json({ error: 'Geçerli bir tarih aralığı seçin.' });
    }
    if (startDate && startDate > endDate) {
      return res.status(400).json({ error: 'Başlangıç tarihi bitiş tarihinden sonra olamaz.' });
    }

    const record = getOne(req.db, `SELECT headers_json AS headersJson
      FROM excel_import_records WHERE dataset_key = ? ORDER BY id LIMIT 1`, [datasetKey]);
    if (!record) {
      return res.json({
        availableRange: { startDate: '', endDate: '' },
        startDate: '',
        endDate: '',
        databaseStats,
        options: { units: [], cashCenters: [], banks: [] },
        summary: { rowCount: 0, totalQuantity: 0 },
        irregularityTypes: [],
        monthlyBankTotals: [],
        monthlyUnitBankTotals: [],
        unitGroups: [],
      });
    }

    const headers = JSON.parse(record.headersJson);
    const findHeader = (name) => headers.find((header) =>
      normalizeExcelHeader(header) === normalizeExcelHeader(name));
    const columns = {
      unit: findHeader('Birim'),
      cashCenter: findHeader('Vezne Merkezi'),
      bank: findHeader('Banka'),
      businessDate: findHeader('İşlem Tarihi'),
      irregularityType: findHeader('Düzensizlik Türü'),
      denomination: findHeader('Toplam Küpür'),
      quantity: findHeader('Toplam Adet'),
    };
    const missingColumns = Object.entries(columns)
      .filter(([, header]) => !header)
      .map(([key]) => key);
    if (missingColumns.length) {
      return res.status(409).json({ error: `Teslimat Düzensizlikleri Excel'inde gerekli sütunlar bulunamadı: ${missingColumns.join(', ')}.` });
    }

    const unitFilter = typeof req.query.unit === 'string' ? req.query.unit.trim() : '';
    const cashCenterFilter = typeof req.query.cashCenter === 'string' ? req.query.cashCenter.trim() : '';
    const bankFilter = typeof req.query.bank === 'string' ? req.query.bank.trim() : '';
    const includeMonthlyBankTotals = req.query.includeMonthlyBankTotals === '1';
    const includeMonthlyUnitBankTotals = req.query.includeMonthlyUnitBankTotals === '1';
    const businessDateRecordFilter = startDate
      ? `AND i.id IN (
          SELECT record_id FROM excel_import_business_dates
          WHERE dataset_key = ? AND business_date BETWEEN ? AND ?
        )`
      : '';
    const importedRows = getAll(req.db, `SELECT row_json AS rowJson
      FROM excel_import_rows r
      JOIN excel_import_records i ON i.id = r.record_id
      WHERE i.dataset_key = ? ${businessDateRecordFilter}
      ORDER BY i.id, r.row_index`, startDate
      ? [datasetKey, datasetKey, startDate, endDate]
      : [datasetKey]);
    const optionSets = { units: new Set(), cashCenters: new Set(), banks: new Set() };
    const unitGroups = new Map();
    const monthlyBankTotals = new Map();
    const monthlyUnitBankTotals = new Map();
    const irregularityTypes = new Set();
    let rowCount = 0;
    let totalQuantity = 0;

    const dimensionValue = (value) => String(value ?? '').trim().replace(/\s+/g, ' ') || 'Belirtilmedi';

    for (const [index, item] of importedRows.entries()) {
      const row = JSON.parse(item.rowJson);
      const businessDate = parseExcelBusinessDate(row[columns.businessDate]);
      if (!businessDate || (startDate && (businessDate < startDate || businessDate > endDate))) continue;
      const unit = dimensionValue(row[columns.unit]);
      const cashCenter = dimensionValue(row[columns.cashCenter]);
      const bank = dimensionValue(row[columns.bank]);
      const irregularityType = dimensionValue(row[columns.irregularityType]);
      optionSets.units.add(unit);
      if (!unitFilter || unit === unitFilter) {
        optionSets.cashCenters.add(cashCenter);
        if (!cashCenterFilter || cashCenter === cashCenterFilter) optionSets.banks.add(bank);
      }
      if ((unitFilter && unit !== unitFilter) ||
          (cashCenterFilter && cashCenter !== cashCenterFilter) ||
          (bankFilter && bank !== bankFilter)) continue;

      const quantity = parseExcelAmount(row[columns.quantity]);
      if (!Number.isInteger(quantity) || quantity < 0) {
        return res.status(409).json({ error: `${index + 1}. aktarılmış satırdaki Toplam Adet geçerli bir tam sayı değil.` });
      }
      irregularityTypes.add(irregularityType);
      const unitGroup = unitGroups.get(unit) || {
        unit,
        rowCount: 0,
        totalQuantity: 0,
        quantities: new Map(),
        banks: new Map(),
      };
      const bankAggregate = unitGroup.banks.get(bank) || {
        bank,
        totalQuantity: 0,
        quantities: new Map(),
        denominations: new Map(),
      };
      bankAggregate.totalQuantity += quantity;
      bankAggregate.quantities.set(irregularityType, (bankAggregate.quantities.get(irregularityType) || 0) + quantity);
      if (includeMonthlyBankTotals) {
        const period = businessDate.slice(0, 7);
        const monthBanks = monthlyBankTotals.get(period) || new Map();
        monthBanks.set(bank, (monthBanks.get(bank) || 0) + quantity);
        monthlyBankTotals.set(period, monthBanks);
      }
      if (includeMonthlyUnitBankTotals) {
        const period = businessDate.slice(0, 7);
        const monthUnits = monthlyUnitBankTotals.get(period) || new Map();
        const unitBanks = monthUnits.get(unit) || new Map();
        unitBanks.set(bank, (unitBanks.get(bank) || 0) + quantity);
        monthUnits.set(unit, unitBanks);
        monthlyUnitBankTotals.set(period, monthUnits);
      }
      const denomination = dimensionValue(row[columns.denomination]);
      const denominationAggregate = bankAggregate.denominations.get(denomination) || {
        denomination,
        totalQuantity: 0,
        quantities: new Map(),
      };
      denominationAggregate.totalQuantity += quantity;
      denominationAggregate.quantities.set(
        irregularityType,
        (denominationAggregate.quantities.get(irregularityType) || 0) + quantity
      );
      bankAggregate.denominations.set(denomination, denominationAggregate);
      unitGroup.banks.set(bank, bankAggregate);
      unitGroup.rowCount += 1;
      unitGroup.totalQuantity += quantity;
      unitGroup.quantities.set(irregularityType, (unitGroup.quantities.get(irregularityType) || 0) + quantity);
      unitGroups.set(unit, unitGroup);
      rowCount += 1;
      totalQuantity += quantity;
    }

    const sortedIrregularityTypes = [...irregularityTypes]
      .sort((left, right) => left.localeCompare(right, 'tr-TR'));
    res.json({
      availableRange: {
        startDate: availableRange?.startDate || '',
        endDate: availableRange?.endDate || '',
      },
      startDate,
      endDate,
      databaseStats,
      options: {
        units: [...optionSets.units].sort((a, b) => a.localeCompare(b, 'tr-TR')),
        cashCenters: [...optionSets.cashCenters].sort((a, b) => a.localeCompare(b, 'tr-TR')),
        banks: [...optionSets.banks].sort((a, b) => a.localeCompare(b, 'tr-TR')),
      },
      summary: { rowCount, totalQuantity },
      irregularityTypes: sortedIrregularityTypes,
      monthlyBankTotals: includeMonthlyBankTotals
        ? [...monthlyBankTotals.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([period, banks]) => ({
              period,
              banks: [...banks.entries()]
                .map(([bank, totalQuantity]) => ({ bank, totalQuantity }))
                .sort((left, right) => right.totalQuantity - left.totalQuantity ||
                  left.bank.localeCompare(right.bank, 'tr-TR')),
            }))
        : [],
      monthlyUnitBankTotals: includeMonthlyUnitBankTotals
        ? [...monthlyUnitBankTotals.entries()]
            .sort(([left], [right]) => left.localeCompare(right))
            .map(([period, units]) => ({
              period,
              units: [...units.entries()]
                .sort(([left], [right]) => left.localeCompare(right, 'tr-TR'))
                .map(([unit, banks]) => ({
                  unit,
                  banks: [...banks.entries()]
                    .map(([bank, totalQuantity]) => ({ bank, totalQuantity }))
                    .sort((left, right) => right.totalQuantity - left.totalQuantity ||
                      left.bank.localeCompare(right.bank, 'tr-TR')),
                })),
            }))
        : [],
      unitGroups: [...unitGroups.values()]
        .sort((left, right) => left.unit.localeCompare(right.unit, 'tr-TR'))
        .map((group) => ({
          unit: group.unit,
          rowCount: group.rowCount,
          totalQuantity: group.totalQuantity,
          quantities: Object.fromEntries(sortedIrregularityTypes.map((irregularityType) => [
            irregularityType,
            group.quantities.get(irregularityType) || 0,
          ])),
          rows: [...group.banks.values()]
            .sort((left, right) => left.bank.localeCompare(right.bank, 'tr-TR'))
            .map((item) => ({
              bank: item.bank,
              totalQuantity: item.totalQuantity,
              quantities: Object.fromEntries(sortedIrregularityTypes.map((irregularityType) => [
                irregularityType,
                item.quantities.get(irregularityType) || 0,
              ])),
              denominations: [...item.denominations.values()]
                .sort((left, right) => parseExcelAmount(right.denomination) - parseExcelAmount(left.denomination))
                .map((denomination) => ({
                  denomination: denomination.denomination,
                  totalQuantity: denomination.totalQuantity,
                  quantities: Object.fromEntries(sortedIrregularityTypes.map((irregularityType) => [
                    irregularityType,
                    denomination.quantities.get(irregularityType) || 0,
                  ])),
                })),
            })),
        })),
    });
  } catch (error) {
    next(error);
  }
});
app.post('/api/excel-import/records', requireUser, (req, res, next) => {
  let transactionStarted = false;
  try {
    const datasetKey = typeof req.body?.datasetKey === 'string' ? req.body.datasetKey.trim() : '';
    const dataset = EXCEL_IMPORT_DATASETS.find((item) => item.key === datasetKey);
    if (!dataset) return res.status(400).json({ error: 'Geçerli bir Excel veri türü seçin.' });

    const uploadedFileName = typeof req.body?.fileName === 'string'
      ? req.body.fileName.trim().split(/[\\/]/).pop()
      : '';
    if (uploadedFileName.toLocaleLowerCase('tr-TR') !== dataset.fileName.toLocaleLowerCase('tr-TR')) {
      return res.status(400).json({ error: `Seçilen veri türü için “${dataset.fileName}” dosyasını yükleyin.` });
    }

    const recordDate = dataset.recordDateMode === 'today'
      ? currentIstanbulDate()
      : typeof req.body?.recordDate === 'string' ? req.body.recordDate.trim() : '';
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(recordDate) ? new Date(`${recordDate}T00:00:00.000Z`) : null;
    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== recordDate) {
      return res.status(400).json({ error: 'Geçerli bir veri tarihi seçin.' });
    }

    const sheetName = typeof req.body?.sheetName === 'string' ? req.body.sheetName.trim() : '';
    if (!sheetName || sheetName.length > 120) return res.status(400).json({ error: 'Excel sayfa adı geçersiz.' });

    if (!Array.isArray(req.body?.headers) || req.body.headers.length < 1 || req.body.headers.length > 250) {
      return res.status(400).json({ error: 'Excel dosyasında 1 ile 250 arasında sütun başlığı bulunmalıdır.' });
    }
    const headers = req.body.headers.map((header) => typeof header === 'string' ? header.trim() : '');
    if (headers.some((header) => !header || header.length > 200)) {
      return res.status(400).json({ error: 'Boş veya 200 karakteri aşan sütun başlıkları düzeltilmelidir.' });
    }
    const normalizedHeaders = headers.map((header) => header.normalize('NFKC').toLocaleLowerCase('tr-TR'));
    if (new Set(normalizedHeaders).size !== normalizedHeaders.length) {
      return res.status(400).json({ error: 'Excel dosyasında aynı adlı sütun başlıkları birden fazla kez kullanılmış.' });
    }

    if (!Array.isArray(req.body?.rows) || req.body.rows.length > 50000) {
      return res.status(400).json({ error: 'Excel dosyası boş olmalı veya 50.000 satırı aşmamalıdır.' });
    }
    const rows = [];
    for (const [rowIndex, row] of req.body.rows.entries()) {
      if (!Array.isArray(row) || row.length !== headers.length) {
        return res.status(400).json({ error: `${rowIndex + 1}. veri satırının sütun sayısı başlıklarla uyuşmuyor.` });
      }
      if (row.some((value) => value !== null && typeof value !== 'string' &&
          typeof value !== 'number' && typeof value !== 'boolean')) {
        return res.status(400).json({ error: `${rowIndex + 1}. veri satırında desteklenmeyen hücre içeriği var.` });
      }
      if (row.some((value) => typeof value === 'number' && !Number.isFinite(value))) {
        return res.status(400).json({ error: `${rowIndex + 1}. veri satırında geçersiz sayı var.` });
      }
      if (row.some((value) => typeof value === 'string' && value.length > 20000)) {
        return res.status(400).json({ error: `${rowIndex + 1}. veri satırında 20.000 karakteri aşan hücre var.` });
      }
      if (row.some((value) => value !== null && value !== '')) rows.push(row);
    }
    if (!rows.length) return res.status(400).json({ error: 'Kaydedilecek veri satırı bulunamadı.' });

    const businessDates = new Set();
    if (dataset.duplicateRule === 'business-date') {
      const businessDateColumn = headers.findIndex((header) =>
        dataset.businessDateHeaders.some((alias) => normalizeExcelHeader(alias) === normalizeExcelHeader(header)));
      if (businessDateColumn < 0) {
        return res.status(400).json({ error: `Dosyada “${dataset.businessDateHeaders[0]}” sütunu bulunamadı.` });
      }
      for (const [rowIndex, row] of rows.entries()) {
        const businessDate = parseExcelBusinessDate(row[businessDateColumn]);
        if (!businessDate) {
          return res.status(400).json({ error: `${rowIndex + 1}. veri satırında geçerli bir İşlem Tarihi bulunamadı.` });
        }
        businessDates.add(businessDate);
      }
      const duplicateBusinessDates = [...businessDates].filter((businessDate) =>
        getOne(req.db, `SELECT business_date FROM excel_import_business_dates
          WHERE dataset_key = ? AND business_date = ?`, [dataset.key, businessDate]));
      if (duplicateBusinessDates.length) {
        return res.status(409).json({
          error: `İşlem tarihi veritabanında zaten bulunduğu için aktarım yapılmadı: ${duplicateBusinessDates.slice(0, 10).join(', ')}${duplicateBusinessDates.length > 10 ? ', …' : ''}.`,
        });
      }
    } else {
      const existing = getOne(req.db, `SELECT id FROM excel_import_records WHERE dataset_key = ? AND record_date = ?`,
        [dataset.key, recordDate]);
      if (existing) {
        return res.status(409).json({ error: `${dataset.title} için ${recordDate} tarihli veri zaten var; yeni kayıt eklenmedi.` });
      }
    }
    const firstRecord = getOne(req.db, `SELECT headers_json FROM excel_import_records
      WHERE dataset_key = ? ORDER BY id LIMIT 1`, [dataset.key]);
    if (firstRecord && JSON.stringify(JSON.parse(firstRecord.headers_json)) !== JSON.stringify(headers)) {
      return res.status(409).json({ error: 'Bu Excel türünün sütun başlıkları önceki yüklemeyle uyuşmuyor. Başlıkları ve sıralarını kontrol edin.' });
    }

    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    const recordId = run(req.db, `INSERT INTO excel_import_records
      (dataset_key, file_name, sheet_name, record_date, headers_json, row_count, created_by, created_by_username)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      dataset.key, dataset.fileName, sheetName, recordDate, JSON.stringify(headers), rows.length,
      req.auth.user.id, req.auth.user.username,
    ]);
    rows.forEach((row, rowIndex) => {
      const record = Object.fromEntries(headers.map((header, index) => [header, row[index] ?? '']));
      run(req.db, 'INSERT INTO excel_import_rows (record_id, row_index, row_json) VALUES (?, ?, ?)',
        [recordId, rowIndex, JSON.stringify(record)]);
    });
    businessDates.forEach((businessDate) => {
      run(req.db, `INSERT INTO excel_import_business_dates (dataset_key, business_date, record_id)
        VALUES (?, ?, ?)`, [dataset.key, businessDate, recordId]);
    });
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [
      req.auth.user.id, req.auth.user.username, 'excel_import_completed',
      `${dataset.key}:${recordDate}:${rows.length} satır`,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.status(201).json({
      id: recordId,
      dataset: dataset.title,
      recordDate,
      rowCount: rows.length,
      headers,
      businessDates: [...businessDates].sort(),
      message: dataset.duplicateRule === 'business-date'
        ? `${dataset.title} verileri eklendi. Kayıt günü: ${recordDate}; İşlem tarihleri: ${[...businessDates].sort().join(', ')}.`
        : `${dataset.title} için ${recordDate} tarihli ${rows.length} satır veritabanına eklendi.`,
    });
  } catch (error) {
    if (transactionStarted) {
      try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error(rollbackError); }
    }
    if (String(error.message).includes('UNIQUE constraint failed: excel_import_records.dataset_key, excel_import_records.record_date')) {
      return res.status(409).json({ error: 'Bu Excel türü ve tarih için kayıt zaten var; yeni kayıt eklenmedi.' });
    }
    if (String(error.message).includes('UNIQUE constraint failed: excel_import_business_dates.dataset_key, excel_import_business_dates.business_date')) {
      return res.status(409).json({ error: 'Dosyadaki İşlem Tarihi başka bir aktarım sırasında veritabanına eklendi; bu dosya kaydedilmedi.' });
    }
    next(error);
  }
});
app.get('/api/getistegi', async (_req, res, next) => {
  try {
    const response = await fetch(GET_REQUEST_URL);
    const body = await response.text();
    const contentType = response.headers.get('content-type');
    if (contentType) res.set('Content-Type', contentType);
    res.status(response.status).send(body);
  } catch (error) { next(error); }
});
app.get('/api/sayilmamiskapekleme/latest-date', requireUser, requireMenuPath('/sayilmamiskapekleme'), (req, res, next) => {
  try {
    const row = getOne(req.db, `SELECT MAX(record_date) AS latestDate
      FROM get_request_records
      WHERE dataset_key = 'gunluk-sayilmamis-kap'`);
    res.json({ latestDate: row?.latestDate || null });
  } catch (error) { next(error); }
});
app.get('/api/bankalar-tediye/sayilmamis-kap', requireUser, requireMenuPath('/tl-cikis-raporu'), (req, res, next) => {
  try {
    const bankalar = getAll(req.db, `SELECT name AS "Bankalar Listesi", base_name AS "Temel Banka"
      FROM tediye_banks WHERE active = 1 ORDER BY sort_order, name COLLATE NOCASE`);
    const nhf = getAll(req.db, `SELECT bank_name AS BANKA, firm_name AS "FİRMA"
      FROM tediye_nhf_assignments ORDER BY sort_order, bank_name COLLATE NOCASE`);
    const nhfFirms = getAll(req.db, 'SELECT id, name FROM tediye_nhf_firms WHERE active = 1 ORDER BY id').map((firm) => firm.name);
    const latestDate = getOne(req.db, `SELECT MAX(record_date) AS latestDate
      FROM get_request_records
      WHERE dataset_key = 'gunluk-sayilmamis-kap'`)?.latestDate;
    if (!latestDate) return res.json({ recordDate: null, rows: [], bankalar, nhf, nhfFirms });
    const rows = getAll(req.db, `SELECT r.record_date AS kayitTarihi, r.created_by_username AS kaydeden,
      i.bulundugu_sube_depo_vm_durum_adi AS bulunduguSubeDepoVmDurumAdi,
      i.islem_tarihi AS islemTarihi, i.kupur_kodu AS kupurKodu, i.islem_referansi AS islemReferansi,
      i.kap_islenmis_id AS kapIslenmisId, i.sube_depo_vm_durum_adi AS subeDepoVmDurumAdi,
      i.katilimci_adi AS katilimciAdi, i.kap_no AS kapNo, i.paket_sayisi AS paketSayisi,
      i.kap_sayim_durum_kodu AS kapSayimDurumKodu, i.kap_turu AS kapTuru
      FROM get_request_items i
      JOIN get_request_records r ON r.id = i.request_id
      WHERE r.dataset_key = 'gunluk-sayilmamis-kap' AND r.record_date = ?
      ORDER BY i.id`, [latestDate]);
    res.json({ recordDate: latestDate, rows, bankalar, nhf, nhfFirms });
  } catch (error) { next(error); }
});

app.get('/api/bankalar-tediye/state', requireUser, (req, res, next) => {
  try {
    const row = getOne(req.db, 'SELECT state_json, updated_at, updated_by_username FROM tediye_shared_state WHERE id = 1');
    let state = null;
    if (row?.state_json) {
      try { state = JSON.parse(row.state_json); } catch (error) { console.error('Tediye ortak durumu okunamadı:', error); }
    }
    res.json({ state, updatedAt: row?.updated_at || null, updatedBy: row?.updated_by_username || null });
  } catch (error) { next(error); }
});

app.post('/api/bankalar-tediye/state', requireUser, (req, res, next) => {
  try {
    const state = req.body?.state;
    if (!state || typeof state !== 'object' || Array.isArray(state)) return res.status(400).json({ error: 'Tediye ekran durumu geçersiz.' });
    const stateJson = JSON.stringify(state);
    if (stateJson.length > 2000000) return res.status(413).json({ error: 'Tediye ekran durumu çok büyük.' });
    req.db.run(`INSERT INTO tediye_shared_state (id, state_json, updated_at, updated_by, updated_by_username)
      VALUES (1, ?, CURRENT_TIMESTAMP, ?, ?)
      ON CONFLICT(id) DO UPDATE SET state_json = excluded.state_json,
        updated_at = CURRENT_TIMESTAMP, updated_by = excluded.updated_by,
        updated_by_username = excluded.updated_by_username`,
      [stateJson, req.auth.user.id, req.auth.user.username]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_shared_state_saved', 'Tediye ortak ekran durumu kaydedildi');
    res.json({ ok: true, updatedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

app.post('/api/bankalar-tediye/nhf-bank-alias', requireUser, (req, res, next) => {
  try {
    const baseName = typeof req.body?.baseName === 'string' ? req.body.baseName.trim() : '';
    const firmName = typeof req.body?.firmName === 'string' ? req.body.firmName.trim() : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    if (!baseName || !firmName || baseName.length > 160 || firmName.length > 120) {
      return res.status(400).json({ error: 'Banka ve NHF firma bilgileri geçersiz.' });
    }
    if (label.length > 40) return res.status(400).json({ error: 'Görünüm adı en fazla 40 karakter olabilir.' });
    const baseBank = getOne(req.db, 'SELECT id, name FROM tediye_banks WHERE active = 1 AND (name = ? COLLATE NOCASE OR base_name = ? COLLATE NOCASE)', [baseName, baseName]);
    if (!baseBank) return res.status(400).json({ error: 'Etkin banka listesinde bulunmayan banka: ' + baseName });

    const aliasName = label ? `${baseBank.name}-${label}` : `${baseBank.name}-${firmName}`;
    const maxSort = getOne(req.db, 'SELECT COALESCE(MAX(sort_order), 0) AS value FROM tediye_banks')?.value || 0;
    let alias = getOne(req.db, 'SELECT id, name, base_name AS baseName FROM tediye_banks WHERE name = ? COLLATE NOCASE', [aliasName]);
    if (!alias) {
      const id = run(req.db, 'INSERT INTO tediye_banks (name, base_name, sort_order, active) VALUES (?, ?, ?, 1)', [aliasName, baseBank.name, maxSort + 1]);
      alias = selectTediyeBank(req.db, id);
    }

    req.db.run('BEGIN');
    req.db.run('DELETE FROM tediye_nhf_assignments WHERE bank_name = ? COLLATE NOCASE', [aliasName]);
    const sortOrder = getOne(req.db, 'SELECT COALESCE(MAX(sort_order), 0) AS value FROM tediye_nhf_assignments')?.value + 1 || 1;
    req.db.run('INSERT INTO tediye_nhf_assignments (bank_name, firm_name, sort_order) VALUES (?, ?, ?)', [aliasName, firmName, sortOrder]);
    req.db.run('COMMIT');
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_nhf_alias_created', `${aliasName} -> ${firmName}`);
    res.status(201).json({ alias: { name: aliasName, baseName: baseBank.name, firmName } });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('NHF banka adı oluşturma geri alma hatası:', rollbackError); }
    next(error);
  }
});

app.patch('/api/bankalar-tediye/nhf-bank-alias', requireUser, (req, res, next) => {
  try {
    const oldAliasName = typeof req.body?.oldAliasName === 'string' ? req.body.oldAliasName.trim() : '';
    const baseName = typeof req.body?.baseName === 'string' ? req.body.baseName.trim() : '';
    const firmName = typeof req.body?.firmName === 'string' ? req.body.firmName.trim() : '';
    const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    if (!oldAliasName || !baseName || !firmName || !label) {
      return res.status(400).json({ error: 'Eski isim, banka, firma ve görünüm adı zorunlu.' });
    }
    if (label.length > 40) return res.status(400).json({ error: 'Görünüm adı en fazla 40 karakter olabilir.' });

    const baseBank = getOne(req.db, 'SELECT id, name FROM tediye_banks WHERE active = 1 AND (name = ? COLLATE NOCASE OR base_name = ? COLLATE NOCASE)', [baseName, baseName]);
    if (!baseBank) return res.status(400).json({ error: 'Etkin banka listesinde bulunmayan banka: ' + baseName });
    const aliasName = `${baseBank.name}-${label}`;

    req.db.run('BEGIN');
    const existingAlias = getOne(req.db, 'SELECT id, name, base_name AS baseName FROM tediye_banks WHERE name = ? COLLATE NOCASE', [oldAliasName]);
    if (!existingAlias) throw new Error('Düzenlenecek NHF banka kaydı bulunamadı.');
    if (aliasName !== oldAliasName) {
      const duplicate = getOne(req.db, 'SELECT id FROM tediye_banks WHERE name = ? COLLATE NOCASE AND id <> ?', [aliasName, existingAlias.id]);
      if (duplicate) throw new Error('Bu görünüm adı zaten kayıtlı.');
      req.db.run('UPDATE tediye_banks SET name = ?, base_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [aliasName, baseBank.name, existingAlias.id]);
    } else {
      req.db.run('UPDATE tediye_banks SET base_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [baseBank.name, existingAlias.id]);
    }
    req.db.run('UPDATE tediye_nhf_assignments SET bank_name = ?, firm_name = ?, updated_at = CURRENT_TIMESTAMP WHERE bank_name = ? COLLATE NOCASE', [aliasName, firmName, oldAliasName]);
    req.db.run('COMMIT');
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_nhf_alias_updated', `${oldAliasName}->${aliasName}`);
    res.json({ ok: true, alias: { name: aliasName, baseName: baseBank.name, firmName, label } });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('NHF banka adı güncelleme geri alma hatası:', rollbackError); }
    if (error.message) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.delete('/api/bankalar-tediye/nhf-bank-alias', requireUser, (req, res, next) => {
  try {
    const aliasName = typeof req.body?.aliasName === 'string' ? req.body.aliasName.trim() : '';
    if (!aliasName) return res.status(400).json({ error: 'Silinecek NHF banka adı belirtilmeli.' });
    req.db.run('BEGIN');
    const assignment = getOne(req.db, 'SELECT id FROM tediye_nhf_assignments WHERE bank_name = ? COLLATE NOCASE', [aliasName]);
    if (!assignment) throw new Error('Silinecek NHF banka eşleşmesi bulunamadı.');
    req.db.run('DELETE FROM tediye_nhf_assignments WHERE bank_name = ? COLLATE NOCASE', [aliasName]);
    req.db.run('DELETE FROM tediye_banks WHERE name = ? COLLATE NOCASE', [aliasName]);
    req.db.run('COMMIT');
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_nhf_alias_deleted', aliasName);
    res.json({ ok: true });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('NHF banka adı silme geri alma hatası:', rollbackError); }
    if (error.message) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.post('/api/bankalar-tediye/nhf-assignments', requireUser, (req, res, next) => {
  try {
    const assignments = Array.isArray(req.body?.assignments) ? req.body.assignments : [];
    const firms = Array.isArray(req.body?.firms) ? req.body.firms : [];
    if (firms.length !== 5) return res.status(400).json({ error: 'Beş NHF firma adı birlikte gönderilmelidir.' });
    const normalizedFirms = firms.map((firm) => typeof firm === 'string' ? firm.trim() : '');
    if (normalizedFirms.some((firm) => !firm || firm.length > 120) || new Set(normalizedFirms.map((firm) => firm.toLocaleLowerCase('tr-TR'))).size !== 5) {
      return res.status(400).json({ error: 'NHF firma adları boş, uzun veya tekrarlı olamaz.' });
    }
    if (assignments.length > 500) return res.status(400).json({ error: 'Çok fazla NHF banka eşleşmesi gönderildi.' });
    const activeBanks = new Set(getAll(req.db, 'SELECT name FROM tediye_banks WHERE active = 1').map((bank) => bank.name.toLocaleLowerCase('tr-TR')));
    const seenBanks = new Set();
    const normalized = assignments.map((item, index) => {
      const bankName = typeof item?.banka === 'string' ? item.banka.trim() : '';
      const firmName = typeof item?.firma === 'string' ? item.firma.trim() : '';
      if (!bankName || !firmName || bankName.length > 160 || firmName.length > 120) throw new Error('NHF banka eşleşmesi geçersiz.');
      if (!activeBanks.has(bankName.toLocaleLowerCase('tr-TR'))) throw new Error(`Etkin banka listesinde bulunmayan banka: ${bankName}`);
      const bankKey = bankName.toLocaleLowerCase('tr-TR');
      if (seenBanks.has(bankKey)) throw new Error(`Banka birden fazla NHF firmasına atanmış: ${bankName}`);
      seenBanks.add(bankKey);
      return [bankName, firmName, index + 1];
    });
    req.db.run('BEGIN');
    req.db.run('DELETE FROM tediye_nhf_assignments');
    normalized.forEach(([bankName, firmName, sortOrder]) => {
      req.db.run('INSERT INTO tediye_nhf_assignments (bank_name, firm_name, sort_order) VALUES (?, ?, ?)', [bankName, firmName, sortOrder]);
    });
    normalizedFirms.forEach((firmName, index) => {
      req.db.run('UPDATE tediye_nhf_firms SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [firmName, index + 1]);
    });
    req.db.run('COMMIT');
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_nhf_assignments_saved', `${normalized.length} eşleşme`);
    res.json({ ok: true, count: normalized.length });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('NHF eşleşmesi geri alma hatası:', rollbackError); }
    if (error.message.includes('NHF') || error.message.includes('Etkin banka')) return res.status(400).json({ error: error.message });
    next(error);
  }
});
app.get('/api/sayilmamiskapekleme', requireUser, requireMenuPath('/sayilmamiskapekleme'), (req, res, next) => {
  try {
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    const dates = typeof req.query.dates === 'string' ? req.query.dates.split(',').filter(Boolean) : [];
    if (dates.length) {
      if (dates.length > 5000 || dates.some((date) => !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < '2020-01-01' || date > '2031-12-31')) {
        return res.status(400).json({ error: 'Geçersiz tarih seçimi.' });
      }
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
        startDate < '2020-01-01' || endDate > '2031-12-31' || startDate > endDate) {
      if (!dates.length) return res.status(400).json({ error: '2020-2031 arasında geçerli bir tarih aralığı seçin.' });
    }
    const dateClause = dates.length
      ? `r.record_date IN (${dates.map(() => '?').join(',')})`
      : 'r.record_date BETWEEN ? AND ?';
    const dateParams = dates.length ? dates : [startDate, endDate];
    if (!dates.length && (
      startDate < '2020-01-01' || endDate > '2031-12-31' || startDate > endDate
    )) {
      return res.status(400).json({ error: '2020-2031 arasında geçerli bir tarih aralığı seçin.' });
    }
    const rows = getAll(req.db, `SELECT i.id, r.record_date AS kayitTarihi, r.created_by_username AS kaydeden,
      i.bulundugu_sube_depo_vm_durum_adi AS bulunduguSubeDepoVmDurumAdi,
      i.islem_tarihi AS islemTarihi, i.kupur_kodu AS kupurKodu, i.islem_referansi AS islemReferansi,
      i.kap_islenmis_id AS kapIslenmisId, i.sube_depo_vm_durum_adi AS subeDepoVmDurumAdi,
      i.katilimci_adi AS katilimciAdi, i.kap_no AS kapNo, i.paket_sayisi AS paketSayisi,
      i.kap_sayim_durum_kodu AS kapSayimDurumKodu, i.kap_turu AS kapTuru
      FROM get_request_items i
      JOIN get_request_records r ON r.id = i.request_id
      WHERE r.dataset_key = 'gunluk-sayilmamis-kap' AND ${dateClause}
      ORDER BY r.record_date DESC, i.id DESC`, dateParams);
    res.json({ rows, count: rows.length });
  } catch (error) { next(error); }
});

function slugifyDatasetKey(value) {
  const mapped = String(value || '').toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');
  return mapped.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

function ensureDefinitionDatasetKey(db, definition, requestedKey = '') {
  let datasetKey = requestedKey.trim() || String(definition.datasetKey || '').trim();
  if (!datasetKey) {
    const base = slugifyDatasetKey(definition.name || definition.pagePath) || `get-${definition.id}`;
    datasetKey = getOne(db, 'SELECT id FROM get_request_definitions WHERE dataset_key = ? AND id <> ?', [base, definition.id])
      ? `${base}-${definition.id}`
      : base;
  }
  if (datasetKey !== definition.datasetKey) {
    db.run('UPDATE get_request_definitions SET dataset_key = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [datasetKey, definition.id]);
  }
  return datasetKey;
}

function responseRecords(parsedJson) {
  const records = Array.isArray(parsedJson)
    ? parsedJson
    : Array.isArray(parsedJson?.data)
      ? parsedJson.data
      : Array.isArray(parsedJson?.items)
        ? parsedJson.items
        : parsedJson && typeof parsedJson === 'object' ? [parsedJson] : [];
  return records.length && records.every((record) => record && typeof record === 'object' && !Array.isArray(record))
    ? records
    : null;
}

function getGenericFieldType(records, fieldKey) {
  const values = records.map((record) => record[fieldKey]).filter((value) => value !== null && value !== undefined);
  if (values.length && values.every((value) => typeof value === 'boolean')) return 'boolean';
  if (values.length && values.every((value) => typeof value === 'number' && Number.isFinite(value))) return 'number';
  if (values.length && values.every((value) => typeof value === 'object')) return 'json';
  if (values.length && values.every((value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|\s|$)/.test(value))) return 'date';
  return 'text';
}

function syncGenericFields(db, definitionId, records) {
  const keys = [];
  const seen = new Set();
  records.forEach((record) => Object.keys(record).forEach((key) => {
    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }));
  keys.forEach((fieldKey, sortOrder) => {
    if (!getOne(db, 'SELECT id FROM get_request_fields WHERE definition_id = ? AND field_key = ?', [definitionId, fieldKey])) {
      run(db, `INSERT INTO get_request_fields (definition_id, field_key, field_type, sort_order)
        VALUES (?, ?, ?, ?)`, [definitionId, fieldKey, getGenericFieldType(records, fieldKey), sortOrder]);
    }
  });
  return getAll(db, `SELECT id, field_key AS fieldKey, field_type AS fieldType, sort_order AS sortOrder
    FROM get_request_fields WHERE definition_id = ? AND active = 1 ORDER BY sort_order, id`, [definitionId]);
}

function serializeGenericValue(value) {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

app.post('/api/getistegi/records', requireUser, async (req, res, next) => {
  try {
    const rawResponse = typeof req.body?.rawResponse === 'string' ? req.body.rawResponse.trim() : '';
    const sourceUrl = typeof req.body?.sourceUrl === 'string' ? req.body.sourceUrl.trim() : '';
    const parsedJson = req.body?.parsedJson;
    const requestedDatasetKey = typeof req.body?.datasetKey === 'string' ? req.body.datasetKey.trim() : '';
    const requestedDefinitionId = req.body?.definitionId === undefined || req.body?.definitionId === '' ? null : Number(req.body.definitionId);
    const recordDate = typeof req.body?.recordDate === 'string' ? req.body.recordDate.trim() : '';
    if (!rawResponse) return res.status(400).json({ error: 'Kaydedilecek cevap boş olamaz.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(recordDate)) return res.status(400).json({ error: 'Geçerli bir kayıt tarihi seçin.' });
    if (requestedDefinitionId !== null && !Number.isInteger(requestedDefinitionId)) {
      return res.status(400).json({ error: 'GET tanımı kimliği geçersiz.' });
    }
    const db = await databaseReady;
    let definition = requestedDefinitionId === null
      ? null
      : getOne(db, `SELECT id, name, page_path AS pagePath, dataset_key AS datasetKey
        FROM get_request_definitions WHERE id = ? AND active = 1`, [requestedDefinitionId]);
    if (requestedDefinitionId !== null && !definition) {
      return res.status(404).json({ error: 'Etkin GET tanımı bulunamadı.' });
    }
    const datasetKey = definition ? ensureDefinitionDatasetKey(db, definition, requestedDatasetKey) : requestedDatasetKey;
    if (!datasetKey) return res.status(400).json({ error: 'Veri kümesi adı zorunludur.' });
    if (definition && datasetKey === 'gunluk-sayilmamis-kap' && definition.datasetKey !== 'gunluk-sayilmamis-kap') {
      return res.status(400).json({ error: 'Bu veri kümesi Sayılmamış Kap kayıtlarına ayrılmıştır. BTCTURKAPI için farklı bir dataset anahtarı kullanın.' });
    }
    if (datasetKey === 'gunluk-sayilmamis-kap') definition = null;
    const records = responseRecords(parsedJson);
    if (!records) return res.status(400).json({ error: 'Beklenen veri satırı bulunamadı.' });
    if (definition && !Object.keys(records[0]).length) return res.status(400).json({ error: 'Cevapta algılanabilir başlık bulunamadı.' });
    if (!definition) {
      const invalidFields = GET_REQUEST_FIELDS.filter((field) => records.some((record) => !Object.prototype.hasOwnProperty.call(record, field)));
      if (invalidFields.length) {
        return res.status(400).json({ error: `Beklenen başlıklar eksik veya uyumsuz: ${invalidFields.join(', ')}` });
      }
    }
    if (getOne(db, 'SELECT id FROM get_request_records WHERE dataset_key = ? AND record_date = ?', [datasetKey, recordDate])) {
      return res.status(409).json({ error: `${datasetKey} için ${recordDate} tarihli kayıt zaten var.` });
    }
    const id = run(db, `INSERT INTO get_request_records (
        definition_id, source_url, raw_response, parsed_json, dataset_key, record_date, created_by, created_by_username
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
        definition?.id || null,
        sourceUrl,
        rawResponse,
        JSON.stringify(parsedJson),
        datasetKey,
        recordDate,
        req.auth.user.id,
        req.auth.user.username,
      ]);
    let fields = [];
    if (definition) {
      fields = syncGenericFields(db, definition.id, records);
      records.forEach((record, rowIndex) => {
        run(db, 'INSERT INTO get_request_rows (record_id, row_index, row_json) VALUES (?, ?, ?)', [
          id, rowIndex, JSON.stringify(record),
        ]);
      });
    } else {
      for (const record of records) {
        const value = (key) => serializeGenericValue(record[key]);
        run(db, `INSERT INTO get_request_items (
            request_id, bulundugu_sube_depo_vm_durum_adi, islem_tarihi, kupur_kodu, islem_referansi,
            kap_islenmis_id, sube_depo_vm_durum_adi, katilimci_adi, kap_no, paket_sayisi,
            kap_sayim_durum_kodu, kap_turu, created_by, created_by_username
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
          id,
          value('bulunduguSubeDepoVmDurumAdi'),
          value('islemTarihi'),
          value('kupurKodu'),
          value('islemReferansi'),
          value('kapIslenmisId'),
          value('subeDepoVmDurumAdi'),
          value('katilimciAdi'),
          value('kapNo'),
          value('paketSayisi'),
          value('kapSayimDurumKodu'),
          value('kapTuru'),
          req.auth.user.id,
          req.auth.user.username,
        ]);
      }
    }
    saveDatabase(db, databasePath);
    res.status(201).json({
      id,
      datasetKey,
      fields,
      itemCount: records.length,
      message: `Cevap veritabanına kaydedildi. ${fields.length ? `${fields.length} başlık otomatik algılandı.` : ''}`.trim(),
    });
  } catch (error) { next(error); }
});
app.get('/api/getistegi/fields', requireUser, (req, res, next) => {
  try {
    const definitionId = Number(req.query.definitionId);
    if (!Number.isInteger(definitionId)) return res.status(400).json({ error: 'GET tanımı kimliği geçersiz.' });
    const definition = getOne(req.db, 'SELECT id FROM get_request_definitions WHERE id = ? AND active = 1', [definitionId]);
    if (!definition) return res.status(404).json({ error: 'Etkin GET tanımı bulunamadı.' });
    const fields = getAll(req.db, `SELECT id, field_key AS fieldKey, field_type AS fieldType, sort_order AS sortOrder
      FROM get_request_fields WHERE definition_id = ? AND active = 1 ORDER BY sort_order, id`, [definitionId]);
    res.json({ fields });
  } catch (error) { next(error); }
});

app.get('/api/getistegi/records/summary', requireUser, (req, res, next) => {
  try {
    const definitionId = Number(req.query.definitionId);
    if (!Number.isInteger(definitionId)) return res.status(400).json({ error: 'GET tanımı kimliği geçersiz.' });
    const definition = getOne(req.db, 'SELECT id, name, dataset_key AS datasetKey FROM get_request_definitions WHERE id = ?', [definitionId]);
    if (!definition) return res.status(404).json({ error: 'GET tanımı bulunamadı.' });
    const recordCount = Number(getOne(req.db, `SELECT COUNT(*) AS count FROM get_request_records
      WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)`, [definitionId, definition.datasetKey]).count) || 0;
    const rowCount = Number(getOne(req.db, `SELECT COUNT(*) AS count FROM get_request_rows gr
      JOIN get_request_records r ON r.id = gr.record_id
      WHERE r.definition_id = ? OR (r.definition_id IS NULL AND r.dataset_key = ?)`, [definitionId, definition.datasetKey]).count) || 0;
    const itemCount = Number(getOne(req.db, `SELECT COUNT(*) AS count FROM get_request_items gi
      JOIN get_request_records r ON r.id = gi.request_id
      WHERE r.definition_id = ? OR (r.definition_id IS NULL AND r.dataset_key = ?)`, [definitionId, definition.datasetKey]).count) || 0;
    res.json({ definitionName: definition.name || `GET tanımı #${definition.id}`, recordCount, rowCount, itemCount });
  } catch (error) { next(error); }
});

app.delete('/api/getistegi/records', requireUser, async (_req, res, next) => {
  try {
    const db = await databaseReady;
    const definitionId = Number(_req.query.definitionId);
    if (!Number.isInteger(definitionId)) return res.status(400).json({ error: 'Silme işlemi için GET tanımı seçilmelidir.' });
    const definition = getOne(db, 'SELECT id, dataset_key AS datasetKey FROM get_request_definitions WHERE id = ?', [definitionId]);
    if (!definition) return res.status(404).json({ error: 'GET tanımı bulunamadı.' });
    const datasetKey = definition.datasetKey || '';
    const itemCount = Number(getOne(db, `SELECT COUNT(*) AS count FROM get_request_items gi
      JOIN get_request_records r ON r.id = gi.request_id
      WHERE r.definition_id = ? OR (r.definition_id IS NULL AND r.dataset_key = ?)`, [definitionId, datasetKey]).count) || 0;
    const rowCount = Number(getOne(db, `SELECT COUNT(*) AS count FROM get_request_rows gr
      JOIN get_request_records r ON r.id = gr.record_id
      WHERE r.definition_id = ? OR (r.definition_id IS NULL AND r.dataset_key = ?)`, [definitionId, datasetKey]).count) || 0;
    const recordCount = Number(getOne(db, `SELECT COUNT(*) AS count FROM get_request_records
      WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)`, [definitionId, datasetKey]).count) || 0;
    db.run(`DELETE FROM get_request_items WHERE request_id IN (
      SELECT id FROM get_request_records WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)
    )`, [definitionId, datasetKey]);
    db.run(`DELETE FROM get_request_rows WHERE record_id IN (
      SELECT id FROM get_request_records WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)
    )`, [definitionId, datasetKey]);
    db.run(`DELETE FROM get_request_records
      WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)`, [definitionId, datasetKey]);
    saveDatabase(db, databasePath);
    const remaining = Number(getOne(db, 'SELECT COUNT(*) AS count FROM get_request_records WHERE definition_id = ?', [definitionId]).count) || 0;
    res.json({ message: `${recordCount} kayıt, ${itemCount + rowCount} veri satırı silindi.`, remaining });
  } catch (error) { next(error); }
});
app.delete('/api/getistegi/records/latest', requireUser, async (req, res, next) => {
  try {
    const db = await databaseReady;
    const definitionId = Number(req.query.definitionId);
    if (!Number.isInteger(definitionId)) return res.status(400).json({ error: 'Silme işlemi için GET tanımı seçilmelidir.' });
    const definition = getOne(db, 'SELECT id, dataset_key AS datasetKey FROM get_request_definitions WHERE id = ?', [definitionId]);
    if (!definition) return res.status(404).json({ error: 'GET tanımı bulunamadı.' });
    const record = getOne(db, `SELECT id
      FROM get_request_records
      WHERE definition_id = ? OR (definition_id IS NULL AND dataset_key = ?)
      ORDER BY record_date DESC, id DESC
      LIMIT 1`, [definitionId, definition.datasetKey || '']);
    if (!record) return res.status(404).json({ error: 'Silinecek kayıt yok.' });
    db.run('DELETE FROM get_request_items WHERE request_id = ?', [record.id]);
    db.run('DELETE FROM get_request_rows WHERE record_id = ?', [record.id]);
    db.run('DELETE FROM get_request_records WHERE id = ?', [record.id]);
    saveDatabase(db, databasePath);
    res.json({ message: `Son kayıt (${record.id}) silindi.` });
  } catch (error) { next(error); }
});
app.delete('/api/getistegi/records/by-date', requireUser, async (req, res, next) => {
  try {
    const definitionId = Number(req.query.definitionId);
    const datasetKey = typeof req.query.datasetKey === 'string' ? req.query.datasetKey.trim() : '';
    const recordDate = typeof req.query.recordDate === 'string' ? req.query.recordDate.trim() : '';
    if (!Number.isInteger(definitionId) || !datasetKey || !/^\d{4}-\d{2}-\d{2}$/.test(recordDate)) {
      return res.status(400).json({ error: 'GET tanımı, veri kümesi ve geçerli tarih zorunludur.' });
    }
    const db = await databaseReady;
    const record = getOne(db, `SELECT id
      FROM get_request_records
      WHERE (definition_id = ? OR definition_id IS NULL)
        AND dataset_key = ?
        AND record_date = ?
      LIMIT 1`, [definitionId, datasetKey, recordDate]);
    if (!record) return res.status(404).json({ error: 'Bu tarih için kayıt bulunamadı.' });
    db.run('DELETE FROM get_request_items WHERE request_id = ?', [record.id]);
    db.run('DELETE FROM get_request_rows WHERE record_id = ?', [record.id]);
    db.run('DELETE FROM get_request_records WHERE id = ?', [record.id]);
    saveDatabase(db, databasePath);
    res.json({ message: `${recordDate} tarihli kayıt silindi.` });
  } catch (error) { next(error); }
});
app.get('/setup', async (req, res, next) => {
  try {
    const db = await databaseReady;
    if (!isLocalRequest(req) || getOne(db, "SELECT id FROM users WHERE role = 'admin'")) return res.sendStatus(404);
    res.sendFile(path.join(__dirname, 'setup.html'));
  } catch (error) { next(error); }
});
app.get('/admin', requirePageUser, (req, res) => {
  if (req.auth.user.role !== 'admin') return res.status(403).send('Bu ekran yalnızca admin kullanıcılarına açıktır.');
  res.sendFile(path.join(__dirname, 'admin.html'));
});
app.get('/admin-panel', requirePageUser, (req, res) => {
  if (req.auth.user.role !== 'admin') return res.status(403).send('Bu ekran yalnızca admin kullanıcılarına açıktır.');
  res.sendFile(path.join(__dirname, 'admin.html'));
});
app.get('/database-status-content', requirePageUser, requireAdmin, (_req, res) => {
  res.sendFile(path.join(__dirname, 'database-status.html'));
});
app.get('/kasa-content', requirePageUser, (req, res) => {
  res.sendFile(path.join(__dirname, 'Kasa_Vaziyeti.html'));
});
app.get('/personnel-list-content', requirePageUser, requireMenuPath('/personel-listesi'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'personel-listesi.html'));
});
app.get('/banka-nhf-exit', requirePageUser, (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/banka-nhf-exit-content', requirePageUser, (_req, res) => {
  res.sendFile(path.join(__dirname, 'banka-nhf-exit.html'));
});
app.get('/sube-grup', requirePageUser, requireMenuPath('/sube-grup'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/sube-grup-content', requirePageUser, requireMenuPath('/sube-grup'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'sube-grup.html'));
});
app.get('/admin/banka-nhf-exit-content', requirePageUser, requireAdmin, (_req, res) => {
  res.sendFile(path.join(__dirname, 'banka-nhf-exit.html'));
});
function validTahsilatTime(value) {
  if (value === null || value === undefined || value === '') return null;
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function validTahsilatDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function normalizePersonnelName(value) {
  return String(value || '').trim().replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .toUpperCase();
}
function getPersonnelProfilesByName(db) {
  const profiles = new Map();
  const ambiguousNames = new Set();
  const employees = getAll(db, `SELECT TRIM(ad || ' ' || soyad) AS name,
      sicil, pozisyon AS position, unvan AS title
    FROM personnel_records WHERE active = 1 AND TRIM(ad || ' ' || soyad) <> ''
    ORDER BY name COLLATE NOCASE, sicil COLLATE NOCASE`);
  employees.forEach((employee) => {
    const key = normalizePersonnelName(employee.name);
    if (ambiguousNames.has(key)) return;
    const profile = {
      name: employee.name.trim(),
      sicil: String(employee.sicil || '').trim(),
      position: String(employee.position || '').trim(),
      title: String(employee.title || '').trim(),
    };
    const existing = profiles.get(key);
    if (!existing) {
      profiles.set(key, profile);
      return;
    }
    const hasConflict = ['sicil', 'position', 'title'].some((field) =>
      existing[field] && profile[field] && existing[field] !== profile[field]);
    if (hasConflict) {
      profiles.delete(key);
      ambiguousNames.add(key);
      return;
    }
    ['sicil', 'position', 'title'].forEach((field) => {
      existing[field] = existing[field] || profile[field];
    });
  });
  return profiles;
}
app.get('/api/banka-nhf-exit', requireUser, (req, res) => {
  if ((req.query.startDate && !validTahsilatDate(req.query.startDate)) ||
    (req.query.endDate && !validTahsilatDate(req.query.endDate))) {
    return res.status(400).json({ error: 'Filtre tarihleri geçerli olmalıdır.' });
  }
  const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : '';
  const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : '';
  const firmId = req.query.firmId ? Number(req.query.firmId) : 0;
  if (!Number.isInteger(firmId) || firmId < 0) return res.status(400).json({ error: 'Banka/NHF filtresi geçersiz.' });
  const firms = getAll(req.db, `SELECT id, name, sort_order AS sortOrder, active
    FROM tahsilat_firms WHERE active = 1 OR ? = 1 ORDER BY sort_order, name COLLATE NOCASE`,
  [req.auth.user.role === 'admin' ? 1 : 0]).map((firm) => ({ ...firm, active: Boolean(firm.active) }));
  const availableRange = getOne(req.db, `SELECT MIN(record_date) AS startDate, MAX(record_date) AS endDate
    FROM tahsilat_time_records`);
  const where = [];
  const params = [];
  if (startDate) { where.push('r.record_date >= ?'); params.push(startDate); }
  if (endDate) { where.push('r.record_date <= ?'); params.push(endDate); }
  if (firmId) { where.push('r.firm_id = ?'); params.push(firmId); }
  let records = getAll(req.db, `SELECT r.id, r.firm_id AS firmId, f.name AS firmName,
      r.record_date AS recordDate, r.entry_time AS entryTime, r.exit_time AS exitTime,
      r.note, r.created_at AS createdAt, creator.display_name AS createdBy,
      r.updated_at AS updatedAt, editor.display_name AS updatedBy
    FROM tahsilat_time_records r JOIN tahsilat_firms f ON f.id = r.firm_id
    LEFT JOIN users creator ON creator.id = r.created_by
    LEFT JOIN users editor ON editor.id = COALESCE(r.updated_by, r.created_by)
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY r.record_date DESC, f.sort_order, f.name COLLATE NOCASE`, params);
  if (req.query.includeEditorDetails === '1') {
    const profiles = getPersonnelProfilesByName(req.db);
    records = records.map((record) => {
      const profile = profiles.get(normalizePersonnelName(record.updatedBy));
      return {
        ...record,
        updatedByName: profile?.name || record.updatedBy || '',
        updatedBySicil: profile?.sicil || '',
        updatedByPosition: profile?.position || '',
        updatedByTitle: profile?.title || '',
      };
    });
  }
  res.json({ firms, records, isAdmin: req.auth.user.role === 'admin', availableRange });
});
app.post('/api/banka-nhf-exit/records/bulk', requireUser, (req, res, next) => {
  let transactionStarted = false;
  try {
    const recordDate = req.body?.recordDate;
    const inputRecords = req.body?.records;
    if (!validTahsilatDate(recordDate) || !Array.isArray(inputRecords)) {
      return res.status(400).json({ error: 'Geçerli tarih ve banka/NHF kayıt listesi gönderilmelidir.' });
    }
    const seenFirmIds = new Set();
    const recordsToSave = [];
    for (const input of inputRecords) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return res.status(400).json({ error: 'Saat kaydı biçimi geçersiz.' });
      }
      const firmId = Number(input.firmId);
      const entryTime = validTahsilatTime(input.entryTime);
      const exitTime = validTahsilatTime(input.exitTime);
      const note = typeof input.note === 'string' ? input.note.trim() : '';
      if (!Number.isInteger(firmId) || firmId < 1 || seenFirmIds.has(firmId)) {
        return res.status(400).json({ error: 'Banka/NHF satırı geçersiz veya yinelenmiş.' });
      }
      seenFirmIds.add(firmId);
      if (entryTime === undefined || exitTime === undefined) {
        return res.status(400).json({ error: 'Saatleri SS:DD biçiminde girin.' });
      }
      if (note.length > 500) return res.status(400).json({ error: 'Açıklama 500 karakteri geçemez.' });
      const firm = getOne(req.db, 'SELECT id, name FROM tahsilat_firms WHERE id = ? AND active = 1', [firmId]);
      if (!firm) return res.status(400).json({ error: 'Her satırda etkin bir banka/NHF seçilmelidir.' });
      recordsToSave.push({ firmId, firmName: firm.name, entryTime, exitTime, note });
    }
    if (!recordsToSave.length) return res.status(400).json({ error: 'Kaydedilecek banka/NHF satırı bulunamadı.' });

    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    let savedCount = 0;
    let deletedCount = 0;
    recordsToSave.forEach((record) => {
      const existing = getOne(req.db, 'SELECT id FROM tahsilat_time_records WHERE firm_id = ? AND record_date = ?', [record.firmId, recordDate]);
      if (!record.entryTime && !record.exitTime && !record.note) {
        if (existing) {
          req.db.run('DELETE FROM tahsilat_time_records WHERE id = ?', [existing.id]);
          req.db.run('INSERT INTO audit_log (user_id, username, event, details) VALUES (?, ?, ?, ?)',
            [req.auth.user.id, req.auth.user.username, 'tahsilat_time_deleted', `${record.firmName}:${recordDate}`]);
          deletedCount += 1;
        }
        return;
      }
      if (existing) {
        req.db.run(`UPDATE tahsilat_time_records SET entry_time = ?, exit_time = ?, note = ?,
          updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [record.entryTime, record.exitTime, record.note, req.auth.user.id, existing.id]);
      } else {
        run(req.db, `INSERT INTO tahsilat_time_records
          (firm_id, record_date, entry_time, exit_time, note, created_by, updated_by)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [record.firmId, recordDate, record.entryTime, record.exitTime, record.note, req.auth.user.id, req.auth.user.id]);
      }
      req.db.run('INSERT INTO audit_log (user_id, username, event, details) VALUES (?, ?, ?, ?)',
        [req.auth.user.id, req.auth.user.username, existing ? 'tahsilat_time_updated' : 'tahsilat_time_created', `${record.firmName}:${recordDate}`]);
      savedCount += 1;
    });
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, savedCount, deletedCount });
  } catch (error) {
    if (!transactionStarted) return next(error);
    try {
      req.db.run('ROLLBACK');
      next(error);
    } catch (rollbackError) {
      next(new AggregateError([error, rollbackError], 'Günlük saat kayıtları kaydedilemedi ve işlem geri alınamadı.'));
    }
  }
});
app.post('/api/banka-nhf-exit/records', requireUser, (req, res, next) => {
  try {
    const firmId = Number(req.body?.firmId);
    const recordDate = req.body?.recordDate;
    const entryTime = validTahsilatTime(req.body?.entryTime);
    const exitTime = validTahsilatTime(req.body?.exitTime);
    const note = typeof req.body?.note === 'string' ? req.body.note.trim() : '';
    if (!Number.isInteger(firmId) || firmId < 1 || !validTahsilatDate(recordDate)) return res.status(400).json({ error: 'Banka/NHF ve geçerli tarih zorunludur.' });
    if (entryTime === undefined || exitTime === undefined) return res.status(400).json({ error: 'Saatleri SS:DD biçiminde girin.' });
    if (note.length > 500) return res.status(400).json({ error: 'Açıklama 500 karakteri geçemez.' });
    if (!entryTime && !exitTime && !note) return res.status(400).json({ error: 'En az bir saat veya açıklama girin.' });
    const firm = getOne(req.db, 'SELECT id, name FROM tahsilat_firms WHERE id = ? AND active = 1', [firmId]);
    if (!firm) return res.status(400).json({ error: 'Etkin banka/NHF seçilmelidir.' });
    const existing = getOne(req.db, 'SELECT id FROM tahsilat_time_records WHERE firm_id = ? AND record_date = ?', [firmId, recordDate]);
    if (existing) {
      req.db.run(`UPDATE tahsilat_time_records SET entry_time = ?, exit_time = ?, note = ?,
        updated_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [entryTime, exitTime, note, req.auth.user.id, existing.id]);
    } else {
      run(req.db, `INSERT INTO tahsilat_time_records
        (firm_id, record_date, entry_time, exit_time, note, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [firmId, recordDate, entryTime, exitTime, note, req.auth.user.id, req.auth.user.id]);
    }
    audit(req.db, req.auth.user.id, req.auth.user.username, existing ? 'tahsilat_time_updated' : 'tahsilat_time_created', `${firm.name}:${recordDate}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});
app.delete('/api/banka-nhf-exit/records/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const record = getOne(req.db, `SELECT f.name AS firmName, r.record_date AS recordDate
      FROM tahsilat_time_records r JOIN tahsilat_firms f ON f.id = r.firm_id WHERE r.id = ?`, [id]);
    if (!record) return res.status(404).json({ error: 'Saat kaydı bulunamadı.' });
    req.db.run('DELETE FROM tahsilat_time_records WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tahsilat_time_deleted', `${record.firmName}:${record.recordDate}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});
app.get('/api/admin/banka-nhf-exit/firms', requireUser, requireAdmin, (req, res) => {
  const firms = getAll(req.db, `SELECT f.id, f.name, f.sort_order AS sortOrder, f.active,
      COUNT(r.id) AS recordCount
    FROM tahsilat_firms f LEFT JOIN tahsilat_time_records r ON r.firm_id = f.id
    GROUP BY f.id ORDER BY f.sort_order, f.name COLLATE NOCASE`)
    .map((firm) => ({ ...firm, active: Boolean(firm.active) }));
  res.json({ firms });
});
app.post('/api/admin/banka-nhf-exit/firms', requireUser, requireAdmin, (req, res, next) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 160) return res.status(400).json({ error: 'Banka/NHF adı zorunludur ve 160 karakteri geçemez.' });
    const sortOrder = Number(req.body?.sortOrder) || 0;
    if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return res.status(400).json({ error: 'Sıra 0 ile 9999 arasında olmalıdır.' });
    const id = run(req.db, 'INSERT INTO tahsilat_firms (name, sort_order) VALUES (?, ?)', [name, sortOrder]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tahsilat_firm_created', name);
    res.status(201).json({ firm: { id, name, sortOrder, active: true } });
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Bu banka/NHF zaten kayıtlı.' });
    next(error);
  }
});
app.patch('/api/admin/banka-nhf-exit/firms/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = getOne(req.db, 'SELECT id, name, sort_order AS sortOrder, active FROM tahsilat_firms WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Banka/NHF bulunamadı.' });
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : existing.name;
    const sortOrder = req.body?.sortOrder === undefined ? existing.sortOrder : Number(req.body.sortOrder);
    const active = req.body?.active === undefined ? Boolean(existing.active) : req.body.active;
    if (!name || name.length > 160 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999 || typeof active !== 'boolean') {
      return res.status(400).json({ error: 'Banka/NHF adı, sıra numarası veya durumu geçersiz.' });
    }
    req.db.run(`UPDATE tahsilat_firms SET name = ?, sort_order = ?, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [name, sortOrder, active ? 1 : 0, id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tahsilat_firm_updated', `${existing.name}->${name}`);
    res.json({ firm: { id, name, sortOrder, active } });
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Bu banka/NHF zaten kayıtlı.' });
    next(error);
  }
});
app.delete('/api/admin/banka-nhf-exit/firms/:id', requireUser, requireAdmin, (req, res, next) => {
  let transactionStarted = false;
  try {
    const id = Number(req.params.id);
    const firm = getOne(req.db, 'SELECT id, name FROM tahsilat_firms WHERE id = ?', [id]);
    if (!firm) return res.status(404).json({ error: 'Banka/NHF bulunamadı.' });
    const recordCount = Number(getOne(req.db, 'SELECT COUNT(*) AS count FROM tahsilat_time_records WHERE firm_id = ?', [id]).count);
    req.db.run('BEGIN');
    transactionStarted = true;
    req.db.run('DELETE FROM tahsilat_time_records WHERE firm_id = ?', [id]);
    req.db.run('DELETE FROM tahsilat_firms WHERE id = ?', [id]);
    req.db.run('INSERT INTO audit_log (user_id, username, event, details) VALUES (?, ?, ?, ?)',
      [req.auth.user.id, req.auth.user.username, 'tahsilat_firm_deleted', `${firm.name}:${recordCount} kayıt`]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, deletedRecords: recordCount });
  } catch (error) {
    if (!transactionStarted) return next(error);
    try {
      req.db.run('ROLLBACK');
      next(error);
    } catch (rollbackError) {
      next(new AggregateError([error, rollbackError], 'Banka/NHF silinemedi ve işlem geri alınamadı.'));
    }
  }
});
app.post('/api/admin/banka-nhf-exit/import', requireUser, requireAdmin, (req, res, next) => {
  let transactionStarted = false;
  try {
    const records = req.body?.records;
    if (!Array.isArray(records) || !records.length || records.length > 30000) {
      return res.status(400).json({ error: 'İçe aktarılacak 1–30.000 arası kayıt bulunmalıdır.' });
    }
    const validated = [];
    for (const [index, item] of records.entries()) {
      const firmName = typeof item?.firmName === 'string' ? item.firmName.trim() : '';
      const recordDate = item?.recordDate;
      const entryTime = validTahsilatTime(item?.entryTime);
      const exitTime = validTahsilatTime(item?.exitTime);
      const note = typeof item?.note === 'string' ? item.note.trim() : '';
      if (!firmName || firmName.length > 160 || !validTahsilatDate(recordDate) ||
        entryTime === undefined || exitTime === undefined || note.length > 500) {
        return res.status(400).json({ error: `Excel içe aktarma kaydı ${index + 1} geçersiz.` });
      }
      if (entryTime || exitTime || note) validated.push({ firmName, recordDate, entryTime, exitTime, note });
    }
    if (!validated.length) return res.status(400).json({ error: 'Aktarılabilir giriş/çıkış saati bulunamadı.' });
    req.db.run('BEGIN');
    transactionStarted = true;
    let imported = 0;
    const firmIds = new Map();
    const firmsByName = new Map(getAll(req.db, 'SELECT id, name FROM tahsilat_firms')
      .map((firm) => [normalizeExcelHeader(firm.name), firm.id]));
    for (const item of validated) {
      const key = normalizeExcelHeader(item.firmName);
      let firmId = firmIds.get(key);
      if (!firmId) {
        const existingFirmId = firmsByName.get(key);
        if (existingFirmId) {
          firmId = existingFirmId;
        } else {
          const nextOrder = Number(getOne(req.db, 'SELECT COALESCE(MAX(sort_order), 0) + 1 AS nextOrder FROM tahsilat_firms').nextOrder);
          firmId = run(req.db, 'INSERT INTO tahsilat_firms (name, sort_order) VALUES (?, ?)', [item.firmName, nextOrder]);
          firmsByName.set(key, firmId);
        }
        firmIds.set(key, firmId);
      }
      req.db.run(`INSERT INTO tahsilat_time_records
        (firm_id, record_date, entry_time, exit_time, note, created_by, updated_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(firm_id, record_date) DO UPDATE SET
          entry_time = COALESCE(excluded.entry_time, tahsilat_time_records.entry_time),
          exit_time = COALESCE(excluded.exit_time, tahsilat_time_records.exit_time),
          note = CASE WHEN excluded.note <> '' THEN excluded.note ELSE tahsilat_time_records.note END,
          updated_by = excluded.updated_by,
          updated_at = CURRENT_TIMESTAMP`,
      [firmId, item.recordDate, item.entryTime, item.exitTime, item.note, req.auth.user.id, req.auth.user.id]);
      imported += 1;
    }
    req.db.run('INSERT INTO audit_log (user_id, username, event, details) VALUES (?, ?, ?, ?)',
      [req.auth.user.id, req.auth.user.username, 'tahsilat_history_imported', `${imported} kayıt`]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.json({ imported });
  } catch (error) {
    if (!transactionStarted) return next(error);
    try {
      req.db.run('ROLLBACK');
      next(error);
    } catch (rollbackError) {
      next(new AggregateError([error, rollbackError], 'İçe aktarma başarısız oldu ve işlem geri alınamadı.'));
    }
  }
});
app.get('/personel-listesi', requirePageUser, requireMenuPath('/personel-listesi'), (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});
app.get('/database-status', requirePageUser, requireAdmin, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/kasa', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));
app.get('/', requirePageUser, (_req, res) => res.sendFile(path.join(__dirname, 'index.html')));

app.post('/api/auth/login', async (req, res, next) => {
  try {
    if (loginRateLimited(req.ip)) return res.status(429).json({ error: 'Çok fazla deneme. 15 dakika sonra tekrar deneyin.' });
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const db = await databaseReady;
    const user = getOne(db, 'SELECT * FROM users WHERE username = ?', [username]);
    if (!user || !user.active || !(await verifyPassword(password, user.password_hash))) {
      loginAttempts.set(req.ip, [...(loginAttempts.get(req.ip) || []), Date.now()]);
      if (user) audit(db, user.id, user.username, 'login_failed');
      else audit(db, null, username || 'bilinmeyen', 'login_failed');
      return res.status(401).json({ error: 'Kullanıcı adı veya parola hatalı.' });
    }
    loginAttempts.delete(req.ip);
    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString();
    run(db, 'INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [user.id, tokenHash, expiresAt]);
    run(db, 'INSERT INTO audit_log (user_id, username, event) VALUES (?, ?, ?)', [user.id, user.username, 'login']);
    saveDatabase(db, databasePath);
    res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieOptions(SESSION_HOURS * 60 * 60)}`);
    res.json({ user: publicUser(user), redirect: '/' });
  } catch (error) { next(error); }
});

app.post('/api/setup/bootstrap', async (req, res, next) => {
  try {
    const db = await databaseReady;
    if (!isLocalRequest(req)) return res.sendStatus(404);
    if (getOne(db, "SELECT id FROM users WHERE role = 'admin'") || bootstrapInProgress) {
      return res.status(409).json({ error: 'İlk yönetici hesabı daha önce oluşturulmuş.' });
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!/^[\p{L}\p{N}._-]{3,40}$/u.test(username)) return res.status(400).json({ error: 'Kullanıcı adı 3–40 karakter olmalı.' });
    if (!displayName || displayName.length > 100) return res.status(400).json({ error: 'Ad soyad zorunludur (en fazla 100 karakter).' });
    if (password.length < 12 || password.length > 200) return res.status(400).json({ error: 'Parola 12–200 karakter arasında olmalı.' });
    bootstrapInProgress = true;
    try {
      const passwordHash = await hashPassword(password);
      if (getOne(db, "SELECT id FROM users WHERE role = 'admin'")) return res.status(409).json({ error: 'İlk admin başka bir istek tarafından oluşturuldu.' });
      const id = run(db, 'INSERT INTO users (username, display_name, password_hash, role) VALUES (?, ?, ?, ?)', [username, displayName, passwordHash, 'admin']);
      audit(db, id, username, 'admin_bootstrapped');
      res.status(201).json({ ok: true });
    } finally {
      bootstrapInProgress = false;
    }
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor.' });
    next(error);
  }
});

app.post('/api/auth/logout', requireUser, (req, res) => {
  req.db.run('UPDATE user_sessions SET logout_at = CURRENT_TIMESTAMP WHERE id = ?', [req.auth.sessionId]);
  run(req.db, 'INSERT INTO audit_log (user_id, username, event) VALUES (?, ?, ?)', [req.auth.user.id, req.auth.user.username, 'logout']);
  saveDatabase(req.db, databasePath);
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${cookieOptions(0)}`);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireUser, (req, res) => {
  const personnelProfile = getPersonnelProfilesByName(req.db)
    .get(normalizePersonnelName(req.auth.user.displayName)) || null;
  res.json({ user: req.auth.user, personnelProfile });
});
app.get('/api/obim/options', requireUser, (req, res, next) => {
  try {
    const banks = getAll(req.db, `SELECT name FROM tediye_banks
      WHERE active = 1 ORDER BY sort_order, name COLLATE NOCASE`).map((bank) => bank.name);
    const deliveryLocations = getAll(req.db, `SELECT list_type AS listType, name
      FROM obim_delivery_locations WHERE active = 1 ORDER BY list_type, sort_order, name COLLATE NOCASE`);
    const machines = getAll(req.db, `SELECT machine_no AS machineNo, speed, area
      FROM obim_machines WHERE active = 1 ORDER BY sort_order, machine_no COLLATE NOCASE`);
    const machineAreas = getAll(req.db, 'SELECT name FROM obim_machine_areas ORDER BY name COLLATE NOCASE')
      .map((area) => area.name);
    const operators = getAll(req.db, `SELECT DISTINCT TRIM(ad || ' ' || soyad) AS name
      FROM personnel_records WHERE active = 1 AND TRIM(ad || ' ' || soyad) <> ''
      ORDER BY name COLLATE NOCASE`).map((operator) => operator.name);
    const operatorRecords = getAll(req.db, `SELECT id, TRIM(ad || ' ' || soyad) AS name, unvan AS title, sicil
      FROM personnel_records WHERE active = 1 AND TRIM(ad || ' ' || soyad) <> ''
      ORDER BY name COLLATE NOCASE, sicil COLLATE NOCASE`);
    res.json({
      banks,
      deliveryLocations: {
        delivery: deliveryLocations.filter((location) => location.listType === 'delivery').map((location) => location.name),
        cities: deliveryLocations.filter((location) => location.listType === 'city').map((location) => location.name),
        branches: deliveryLocations.filter((location) => location.listType === 'branch').map((location) => location.name),
      },
      machines,
      machineAreas,
      operators,
      operatorRecords,
    });
  } catch (error) { next(error); }
});

app.get('/api/obim/fark-tutanagi/latest', requireUser, (req, res, next) => {
  try {
    const latest = getOne(req.db, 'SELECT MAX(report_date) AS report_date FROM obim_fark_tutanak_records');
    if (!latest?.report_date) return res.json({ reportDate: null, records: [] });

    const records = getAll(req.db, `SELECT report_date, username, display_name, personnel_no, headers_json, rows_json, recorded_at
      FROM obim_fark_tutanak_records
      WHERE report_date = ?
      ORDER BY display_name COLLATE NOCASE, username COLLATE NOCASE`, [latest.report_date]);
    res.json({
      reportDate: latest.report_date,
      records: records.map((record) => ({
        reportDate: record.report_date,
        username: record.username,
        displayName: record.display_name,
        personnelNo: record.personnel_no,
        recordedAt: record.recorded_at,
        headers: JSON.parse(record.headers_json),
        rows: JSON.parse(record.rows_json),
      })),
    });
  } catch (error) { next(error); }
});

app.post('/api/obim/fark-tutanagi', requireUser, (req, res, next) => {
  let transactionStarted = false;
  try {
    const reportDate = typeof req.body?.reportDate === 'string' ? req.body.reportDate : '';
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(reportDate) ? new Date(`${reportDate}T00:00:00.000Z`) : null;
    const headers = req.body?.headers;
    const rows = req.body?.rows;
    const overwrite = req.body?.overwrite;

    if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== reportDate) {
      return res.status(400).json({ error: 'Geçerli bir tutanak tarihi gönderin.' });
    }
    if (!Array.isArray(headers) || headers.length !== OBIM_FARK_TUTANAK_HEADERS.length ||
        !headers.every((header, index) => header === OBIM_FARK_TUTANAK_HEADERS[index])) {
      return res.status(400).json({ error: 'Fark tutanağı sütun başlıkları geçersiz.' });
    }
    if (!Array.isArray(rows) || rows.length < 2 || rows.length > 1000 ||
        !rows.every((row) => Array.isArray(row) && row.length === headers.length &&
          row.every((cell) => (typeof cell === 'string' && cell.length <= 200) ||
            (typeof cell === 'number' && Number.isFinite(cell)))) ||
        rows[rows.length - 1][0] !== 'GENEL TOPLAM') {
      return res.status(400).json({ error: 'Kaydedilecek tutanak satırları geçersiz veya eksik.' });
    }
    const bundleSurplusIndex = headers.indexOf('DESTE FAZLA');
    const bundleExplanationIndex = headers.indexOf('DESTE FAZLA AÇIKLAMASI');
    const missingBundleExplanation = rows.slice(0, -1).some((row) =>
      Number(row[bundleSurplusIndex]) > 0 && !String(row[bundleExplanationIndex] ?? '').trim());
    if (missingBundleExplanation) {
      return res.status(400).json({ error: 'Deste fazlası bulunan satırlar için açıklama zorunludur.' });
    }
    if (typeof overwrite !== 'boolean') {
      return res.status(400).json({ error: 'Kayıt güncelleme tercihi geçersiz.' });
    }

    req.db.run('BEGIN');
    transactionStarted = true;
    const existing = getOne(req.db, `SELECT id, recorded_at FROM obim_fark_tutanak_records
      WHERE report_date = ? AND user_id = ?`, [reportDate, req.auth.user.id]);
    if (existing && !overwrite) {
      req.db.run('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({
        code: 'duplicate',
        existingRecord: { reportDate, recordedAt: existing.recorded_at },
      });
    }

    if (existing) {
      req.db.run('DELETE FROM obim_fark_tutanak_records WHERE id = ?', [existing.id]);
    }
    const recordedAt = new Date().toISOString();
    run(req.db, `INSERT INTO obim_fark_tutanak_records
      (report_date, user_id, username, display_name, personnel_no, headers_json, rows_json, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      reportDate,
      req.auth.user.id,
      req.auth.user.username,
      req.auth.user.displayName,
      req.auth.user.personnelNo,
      JSON.stringify(headers),
      JSON.stringify(rows),
      recordedAt,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.status(existing ? 200 : 201).json({
      saved: true,
      overwritten: Boolean(existing),
      record: {
        reportDate,
        username: req.auth.user.username,
        displayName: req.auth.user.displayName,
        recordedAt,
      },
    });
  } catch (error) {
    if (transactionStarted) {
      try {
        req.db.run('ROLLBACK');
      } catch (rollbackError) {
        console.error('OBİM fark tutanağı kaydı geri alınamadı:', rollbackError);
      }
    }
    next(error);
  }
});

const cashValueColumns = ['value_200', 'value_100', 'value_50', 'value_20', 'value_10', 'value_5'];
const cashRowNames = ['YEDEK DEPO', 'TORBA + ÇIKIN', 'FOLDER', 'ARABALAR', 'TEST', 'ORTA KASA', 'GİŞE SAYILACAK', 'BANKNOT DEPOSU', 'GRUP'];

function migrateCashStateFromJson(db) {
  if (getOne(db, 'SELECT row_index FROM cash_state_rows LIMIT 1')) return;
  const sourcePath = path.join(__dirname, 'kasa-vaziyeti-yedek.json');
  if (!fs.existsSync(sourcePath)) return;
  const backup = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
  if (backup.version !== 1 || !Array.isArray(backup.rows) || backup.rows.length !== cashRowNames.length) {
    throw new Error('Kasa yedek JSON dosyası beklenen 9 satırlı biçimde değil.');
  }
  const insertSql = `INSERT INTO cash_state_rows (row_index, row_name, ${cashValueColumns.join(', ')}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
  db.run('BEGIN');
  try {
    backup.rows.forEach((row, rowIndex) => {
      if (row.name !== cashRowNames[rowIndex] || !Array.isArray(row.values) || row.values.length !== cashValueColumns.length ||
          !row.values.every((value) => Number.isSafeInteger(value) && value >= 0)) {
        throw new Error(`Kasa yedek JSON dosyasında ${cashRowNames[rowIndex]} satırı geçersiz.`);
      }
      run(db, insertSql, [rowIndex, row.name, ...row.values]);
    });
    db.run('INSERT OR REPLACE INTO cash_state_meta (id, saved_at, updated_by) VALUES (1, ?, NULL)', [backup.savedAt || new Date().toISOString()]);
    db.run('COMMIT');
    console.log(`${sourcePath} dosyasındaki ${cashRowNames.length} kasa satırı SQLite'a aktarıldı.`);
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }
}

function cashState(db) {
  const rows = getAll(db, `SELECT row_index AS rowIndex, row_name AS name, ${cashValueColumns.join(', ')}
    FROM cash_state_rows ORDER BY row_index`).map((row) => ({
    name: row.name,
    values: cashValueColumns.map((column) => Number(row[column]) || 0),
  }));
  const meta = getOne(db, `SELECT m.saved_at AS savedAt, u.display_name AS updatedBy
    FROM cash_state_meta m LEFT JOIN users u ON u.id = m.updated_by WHERE m.id = 1`);
  return { version: 1, savedAt: meta?.savedAt || null, updatedBy: meta?.updatedBy || null, rows };
}

function saveCashHistorySnapshot(db) {
  const state = cashState(db);
  if (state.rows.length !== cashRowNames.length) return;
  run(db, 'INSERT INTO cash_state_history (saved_at, updated_by, state_json) VALUES (?, (SELECT updated_by FROM cash_state_meta WHERE id = 1), ?)',
    [state.savedAt || new Date().toISOString(), JSON.stringify({ version: state.version, rows: state.rows })]);
  run(db, 'DELETE FROM cash_state_history WHERE id NOT IN (SELECT id FROM cash_state_history ORDER BY id DESC LIMIT 100)');
}

app.get('/api/cash/state', requireUser, (req, res) => res.json(cashState(req.db)));

app.get('/api/cash/history', requireUser, (req, res) => {
  const records = getAll(req.db, `SELECT h.id, h.saved_at AS savedAt, u.display_name AS updatedBy
    FROM cash_state_history h LEFT JOIN users u ON u.id = h.updated_by
    ORDER BY h.id DESC LIMIT 100`);
  res.json({ records });
});

app.post('/api/cash/history/restore', requireUser, (req, res, next) => {
  try {
    const historyId = Number(req.body?.historyId);
    if (!Number.isSafeInteger(historyId) || historyId < 1) return res.status(400).json({ error: 'Eski kayıt seçilmedi.' });
    const record = getOne(req.db, 'SELECT state_json FROM cash_state_history WHERE id = ?', [historyId]);
    if (!record) return res.status(404).json({ error: 'Seçilen kayıt bulunamadı.' });
    const restoredState = JSON.parse(record.state_json);
    if (!Array.isArray(restoredState.rows) || restoredState.rows.length !== cashRowNames.length ||
        restoredState.rows.some((row, index) => row?.name !== cashRowNames[index] || !Array.isArray(row.values) ||
          row.values.length !== cashValueColumns.length || row.values.some((value) => !Number.isSafeInteger(value) || value < 0))) {
      return res.status(409).json({ error: 'Seçilen kaydın içeriği geçerli değil.' });
    }
    req.db.run('BEGIN');
    saveCashHistorySnapshot(req.db);
    const savedAt = new Date().toISOString();
    restoredState.rows.forEach((row, rowIndex) => {
      req.db.run(`UPDATE cash_state_rows SET ${cashValueColumns.map((column) => `${column} = ?`).join(', ')}, updated_at = ? WHERE row_index = ?`,
        [...row.values, savedAt, rowIndex]);
    });
    req.db.run('INSERT OR REPLACE INTO cash_state_meta (id, saved_at, updated_by) VALUES (1, ?, ?)', [savedAt, req.auth.user.id]);
    req.db.run('COMMIT');
    saveDatabase(req.db, databasePath);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'cash_state_restored', `history:${historyId}`);
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, state: cashState(req.db) });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch {}
    next(error);
  }
});

app.patch('/api/cash/cell', requireUser, (req, res, next) => {
  try {
    const rowIndex = Number(req.body?.rowIndex);
    const columnIndex = Number(req.body?.columnIndex);
    const value = req.body?.value;
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= cashRowNames.length ||
        !Number.isInteger(columnIndex) || columnIndex < 0 || columnIndex >= cashValueColumns.length ||
        !Number.isSafeInteger(value) || value < 0) return res.status(400).json({ error: 'Kasa hücresi için geçersiz değer.' });
    const row = getOne(req.db, 'SELECT row_name AS name FROM cash_state_rows WHERE row_index = ?', [rowIndex]);
    if (!row) return res.status(404).json({ error: 'Kasa satırı bulunamadı.' });
    const currentValue = Number(getOne(req.db, `SELECT ${cashValueColumns[columnIndex]} AS value FROM cash_state_rows WHERE row_index = ?`, [rowIndex])?.value) || 0;
    if (currentValue === value) return res.json({ ok: true, state: cashState(req.db) });
    const savedAt = new Date().toISOString();
    saveCashHistorySnapshot(req.db);
    req.db.run(`UPDATE cash_state_rows SET ${cashValueColumns[columnIndex]} = ?, updated_at = ? WHERE row_index = ?`, [value, savedAt, rowIndex]);
    req.db.run('INSERT OR REPLACE INTO cash_state_meta (id, saved_at, updated_by) VALUES (1, ?, ?)', [savedAt, req.auth.user.id]);
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, state: cashState(req.db) });
  } catch (error) { next(error); }
});

app.get('/api/cash/adjustments', requireUser, (req, res) => {
  const entries = getAll(req.db, 'SELECT adjustment_key AS key, value FROM cash_backup_adjustments WHERE user_id = ?', [req.auth.user.id]);
  res.json({ adjustments: Object.fromEntries(entries.map((entry) => [entry.key, Number(entry.value)])) });
});

app.put('/api/cash/adjustments', requireUser, (req, res, next) => {
  try {
    const adjustments = req.body?.adjustments;
    if (!adjustments || typeof adjustments !== 'object' || Array.isArray(adjustments) || Object.keys(adjustments).length > 2000) {
      return res.status(400).json({ error: 'Yedek işlem listesi geçersiz.' });
    }
    const entries = Object.entries(adjustments);
    for (const [key, value] of entries) {
      const match = /^(\d+)-(plus|minus|minus-2)-(\d+)$/.exec(key);
      if (!match || Number(match[1]) >= cashRowNames.length || Number(match[3]) >= cashValueColumns.length ||
          !Number.isSafeInteger(value) || value < 0) return res.status(400).json({ error: 'Yedek işlem değerlerinden biri geçersiz.' });
    }
    req.db.run('BEGIN');
    req.db.run('DELETE FROM cash_backup_adjustments WHERE user_id = ?', [req.auth.user.id]);
    for (const [key, value] of entries) if (value > 0) {
      req.db.run('INSERT INTO cash_backup_adjustments (user_id, adjustment_key, value) VALUES (?, ?, ?)', [req.auth.user.id, key, value]);
    }
    req.db.run('COMMIT');
    saveDatabase(req.db, databasePath);
    res.json({ ok: true });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch {}
    next(error);
  }
});

app.post('/api/cash/commit-adjustments', requireUser, (req, res, next) => {
  try {
    const rows = cashState(req.db).rows;
    if (rows.length !== cashRowNames.length) return res.status(409).json({ error: 'Kasa verisi hazır değil.' });
    const entries = getAll(req.db, 'SELECT adjustment_key AS key, value FROM cash_backup_adjustments WHERE user_id = ?', [req.auth.user.id]);
    const changes = new Map();
    for (const { key, value } of entries) {
      const [, rowPart, operation, columnPart] = /^(\d+)-(plus|minus|minus-2)-(\d+)$/.exec(key) || [];
      const rowIndex = Number(rowPart);
      const columnIndex = Number(columnPart);
      const cellKey = `${rowIndex}-${columnIndex}`;
      const change = changes.get(cellKey) || { rowIndex, columnIndex, plus: 0, minus: 0 };
      if (operation === 'plus') change.plus += Number(value);
      else change.minus += Number(value);
      changes.set(cellKey, change);
    }
    for (const change of changes.values()) {
      if (rows[change.rowIndex].values[change.columnIndex] + change.plus - change.minus < 0) {
        return res.status(400).json({ error: `${rows[change.rowIndex].name} satırında eksi giriş mevcut bakiyeyi aşıyor.` });
      }
    }
    req.db.run('BEGIN');
    saveCashHistorySnapshot(req.db);
    for (const change of changes.values()) {
      const currentValue = rows[change.rowIndex].values[change.columnIndex];
      const savedAt = new Date().toISOString();
      req.db.run(`UPDATE cash_state_rows SET ${cashValueColumns[change.columnIndex]} = ?, updated_at = ? WHERE row_index = ?`, [currentValue + change.plus - change.minus, savedAt, change.rowIndex]);
    }
    req.db.run('DELETE FROM cash_backup_adjustments WHERE user_id = ?', [req.auth.user.id]);
    const savedAt = new Date().toISOString();
    req.db.run('INSERT OR REPLACE INTO cash_state_meta (id, saved_at, updated_by) VALUES (1, ?, ?)', [savedAt, req.auth.user.id]);
    req.db.run('COMMIT');
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, state: cashState(req.db) });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch {}
    next(error);
  }
});

app.get('/api/home/slides', requireUser, (req, res) => {
  const slides = getAll(req.db, `SELECT id, kind, title, summary, display_date AS displayDate
    FROM home_slides WHERE active = 1 ORDER BY id DESC`);
  res.json({ slides });
});

function menuRows(db) {
  const items = getAll(db, `SELECT id, parent_id AS parentId, level, title, group_label AS groupLabel, page_path AS pagePath,
    guide_summary AS guideSummary, guide_actions AS guideActionsRaw, sort_order AS sortOrder, active
    FROM menu_items ORDER BY sort_order, id`).map((item) => ({
    ...item,
    guideActions: String(item.guideActionsRaw || '').split(/\r?\n/).map((action) => action.trim()).filter(Boolean),
    guideActionsRaw: undefined,
  }));
  const grants = getAll(db, 'SELECT menu_item_id AS menuItemId, role_id AS roleId FROM menu_item_roles');
  const rolesByItem = new Map();
  for (const grant of grants) rolesByItem.set(grant.menuItemId, [...(rolesByItem.get(grant.menuItemId) || []), grant.roleId]);
  return items.map((item) => ({ ...item, parentId: item.parentId || null, active: Boolean(item.active), roles: rolesByItem.get(item.id) || [] }));
}

function visibleMenuTree(db, user) {
  const rows = menuRows(db).filter((item) => item.active);
  const byId = new Map(rows.map((item) => [item.id, item]));
  const visibleIds = new Set(rows.filter((item) => user.role === 'admin' || item.roles.includes(user.role)).map((item) => item.id));
  for (const id of [...visibleIds]) {
    let parentId = byId.get(id)?.parentId;
    while (parentId && byId.has(parentId)) { visibleIds.add(parentId); parentId = byId.get(parentId).parentId; }
  }
  const build = (parentId = null) => rows.filter((item) => item.parentId === parentId && visibleIds.has(item.id)).map((item) => {
    const directlyAllowed = user.role === 'admin' || item.roles.includes(user.role);
    return { ...item, structuralOnly: !directlyAllowed, children: build(item.id) };
  });
  const tree = build();
  const getRequestItems = getAll(db, `SELECT id, name, page_path AS pagePath
    FROM get_request_definitions
    WHERE active = 1 AND TRIM(name) <> '' ORDER BY id`).map((item) => ({
    id: `get-request-${item.id}`,
    parentId: 'get-request-menu',
    level: 2,
    title: item.name,
    groupLabel: 'VERİ EKLEME',
    pagePath: item.pagePath || `/getistegi?definitionId=${item.id}`,
    guideSummary: '',
    guideActions: [],
    sortOrder: item.id,
    active: true,
    roles: [],
    structuralOnly: false,
    children: [],
  }));
  const excelImportItem = {
    id: 'excel-import-menu-item',
    parentId: 'get-request-menu',
    level: 2,
    title: 'Excel Datası Ekle',
    groupLabel: 'VERİ EKLEME',
    pagePath: '/excel-veri-ekle',
    guideSummary: '',
    guideActions: [],
    sortOrder: 0,
    active: true,
    roles: [],
    structuralOnly: false,
    children: [],
  };
  tree.push({
    id: 'get-request-menu',
    parentId: null,
    level: 1,
    title: 'Veri Ekleme',
    groupLabel: 'VERİ EKLEME',
    pagePath: '',
    guideSummary: 'Excel dosyalarını ve tanımlı GET kaynaklarını veritabanına aktar.',
    guideActions: ['Excel türünü ve veri tarihini seç', 'Dosyanın sütun başlıklarını kontrol et', 'Verileri veritabanına aktar'],
    sortOrder: 9998,
    active: true,
    roles: [],
    structuralOnly: true,
    children: [...getRequestItems, excelImportItem],
  });
  return tree;
}

function validateMenuItem(input = {}, db, currentId = null) {
  const level = Number(input.level);
  const parentId = input.parentId === '' || input.parentId === null || input.parentId === undefined ? null : Number(input.parentId);
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  let groupLabel = typeof input.groupLabel === 'string' ? input.groupLabel.trim() : '';
  const pagePath = typeof input.pagePath === 'string' ? input.pagePath.trim() : '';
  const guideSummary = typeof input.guideSummary === 'string' ? input.guideSummary.trim() : '';
  const guideActions = (Array.isArray(input.guideActions) ? input.guideActions : typeof input.guideActions === 'string' ? input.guideActions.split(/\r?\n/) : [])
    .map((action) => typeof action === 'string' ? action.trim() : '')
    .filter(Boolean);
  const sortOrder = input.sortOrder === undefined || input.sortOrder === '' ? 0 : Number(input.sortOrder);
  const active = input.active === undefined ? true : input.active;
  const selectedRoles = Array.isArray(input.roles) ? [...new Set(input.roles)] : [];
  if (![1, 2, 3].includes(level)) return { error: 'Menü basamağı 1, 2 veya 3 olmalıdır.' };
  if (!title || title.length > 100) return { error: 'Menü adı zorunludur; en fazla 100 karakter olabilir.' };
  if (level === 1 && parentId !== null) return { error: '1. basamak için üst menü seçilmemelidir.' };
  if (level > 1) {
    const parent = Number.isInteger(parentId) ? getOne(db, 'SELECT id, level, group_label FROM menu_items WHERE id = ? AND active = 1', [parentId]) : null;
    if (!parent || parent.level !== level - 1 || parent.id === currentId) return { error: `${level}. basamak için bir önceki seviyeden etkin bir üst menü seçin.` };
    groupLabel = parent.group_label;
  }
  if (level === 1 && !groupLabel) groupLabel = 'Ana Menü';
  if (groupLabel.length > 40) return { error: 'Menü grubu en fazla 40 karakter olabilir.' };
  if (pagePath && (pagePath.length > 200 || !pagePath.startsWith('/') || pagePath.startsWith('//') || pagePath.includes('\\') || pagePath.includes('..'))) return { error: 'Sayfa yolu uygulama içi / ile başlayan güvenli bir yol olmalıdır.' };
  if (guideSummary.length > 500) return { error: 'Rehber açıklaması en fazla 500 karakter olabilir.' };
  if (guideActions.length > 8 || guideActions.some((action) => action.length > 160)) return { error: 'En fazla 8 rehber maddesi girilebilir; her madde 160 karakteri geçemez.' };
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return { error: 'Sıralama 0 ile 9999 arasında bir tam sayı olmalıdır.' };
  if (typeof active !== 'boolean') return { error: 'Yayın durumu geçersiz.' };
  if (selectedRoles.some((role) => !roleIds.has(role))) return { error: 'Menü için geçersiz bir rol seçildi.' };
  return { item: { level, parentId, title, groupLabel, pagePath, guideSummary, guideActions, sortOrder, active, roles: selectedRoles } };
}

app.get('/api/menu', requireUser, (req, res) => res.json({ items: visibleMenuTree(req.db, req.auth.user) }));

app.get('/api/admin/menu', requireUser, requireAdmin, (req, res) => res.json({ items: menuRows(req.db), roles }));

function saveMenuRoles(db, itemId, selectedRoles) {
  db.run('DELETE FROM menu_item_roles WHERE menu_item_id = ?', [itemId]);
  for (const role of selectedRoles) db.run('INSERT INTO menu_item_roles (menu_item_id, role_id) VALUES (?, ?)', [itemId, role]);
}

function updateMenuGroupForChildren(db, parentId, groupLabel) {
  const children = getAll(db, 'SELECT id FROM menu_items WHERE parent_id = ?', [parentId]);
  for (const child of children) {
    db.run('UPDATE menu_items SET group_label = ? WHERE id = ?', [groupLabel, child.id]);
    updateMenuGroupForChildren(db, child.id, groupLabel);
  }
}

app.post('/api/admin/menu', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validateMenuItem(req.body || {}, req.db);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const item = validation.item;
    const id = run(req.db, `INSERT INTO menu_items (parent_id, level, title, group_label, page_path, guide_summary, guide_actions, sort_order, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [item.parentId, item.level, item.title, item.groupLabel, item.pagePath, item.guideSummary, item.guideActions.join('\n'), item.sortOrder, item.active ? 1 : 0]);
    saveMenuRoles(req.db, id, item.roles);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'menu_item_created', `${item.level}:${item.title}`);
    res.status(201).json({ item: menuRows(req.db).find((entry) => entry.id === id) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/menu/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = Number.isInteger(id) ? getOne(req.db, 'SELECT id, level FROM menu_items WHERE id = ?', [id]) : null;
    if (!existing) return res.status(404).json({ error: 'Menü öğesi bulunamadı.' });
    const validation = validateMenuItem(req.body || {}, req.db, id);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const item = validation.item;
    if (existing.level !== item.level && getOne(req.db, 'SELECT id FROM menu_items WHERE parent_id = ? LIMIT 1', [id])) return res.status(400).json({ error: 'Alt menüsü olan öğenin basamağı değiştirilemez.' });
    req.db.run(`UPDATE menu_items SET parent_id = ?, level = ?, title = ?, group_label = ?, page_path = ?, guide_summary = ?, guide_actions = ?, sort_order = ?, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [item.parentId, item.level, item.title, item.groupLabel, item.pagePath, item.guideSummary, item.guideActions.join('\n'), item.sortOrder, item.active ? 1 : 0, id]);
    if (item.level === 1) updateMenuGroupForChildren(req.db, id, item.groupLabel);
    saveMenuRoles(req.db, id, item.roles);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'menu_item_updated', `${item.level}:${item.title}`);
    res.json({ item: menuRows(req.db).find((entry) => entry.id === id) });
  } catch (error) { next(error); }
});

app.delete('/api/admin/menu/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = getOne(req.db, 'SELECT title, level FROM menu_items WHERE id = ?', [id]);
    if (!item) return res.status(404).json({ error: 'Menü öğesi bulunamadı.' });
    req.db.run('DELETE FROM menu_items WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'menu_item_deleted', `${item.level}:${item.title}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

function getRequestParameters(db, definitionId) {
  return getAll(db, `SELECT id, parameter_key AS key, label, parameter_type AS type,
    required, default_value AS defaultValue, options_json AS optionsJson, sort_order AS sortOrder
    FROM get_request_parameters
    WHERE definition_id = ? AND active = 1
    ORDER BY sort_order, id`, [definitionId]).map((parameter) => ({
    ...parameter,
    required: Boolean(parameter.required),
    options: JSON.parse(parameter.optionsJson || '[]'),
    optionsJson: undefined,
  }));
}

function getRequestPayloads(db, definitionId) {
  return getAll(db, `SELECT id, name, payload, sort_order AS sortOrder
    FROM get_request_payloads WHERE definition_id = ? AND active = 1 ORDER BY sort_order, id`, [definitionId]);
}

function getRequestDefinitionRows(db) {
  return getAll(db, `SELECT id, name, page_path AS pagePath, request_url AS requestUrl,
    dataset_key AS datasetKey, payload, request_headers AS requestHeaders, active,
    created_at AS createdAt, updated_at AS updatedAt
    FROM get_request_definitions ORDER BY id`).map((item) => ({
    ...item,
    active: Boolean(item.active),
    parameters: getRequestParameters(db, item.id),
    payloadOptions: getRequestPayloads(db, item.id),
  }));
}

function ensureGetRequestDefinition(db) {
  if (!getOne(db, 'SELECT id FROM get_request_definitions LIMIT 1')) {
    db.run('INSERT INTO get_request_definitions (name) VALUES (?)', ['']);
  }
}

function validateGetRequestDefinition(input = {}, db, currentId = null) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const pagePath = typeof input.pagePath === 'string' ? input.pagePath.trim() : '';
  const requestUrl = typeof input.requestUrl === 'string' ? input.requestUrl.trim() : '';
  const datasetKey = typeof input.datasetKey === 'string' ? input.datasetKey.trim() : '';
  const payload = typeof input.payload === 'string' ? input.payload.trim() : '';
  const requestHeaders = typeof input.requestHeaders === 'string' ? input.requestHeaders.trim() : '';
  let payloadOptions = [];
  let parameters = [];
  try {
    parameters = input.parametersJson ? JSON.parse(input.parametersJson) : [];
    payloadOptions = input.payloadOptionsJson ? JSON.parse(input.payloadOptionsJson) : [];
  } catch {
    return { error: 'GET parametreleri ve payload seçenekleri geçerli JSON olmalıdır.' };
  }
  if (!Array.isArray(parameters) || parameters.length > 30) {
    return { error: 'En fazla 30 GET parametresi tanımlanabilir.' };
  }
  const parameterKeys = new Set();
  for (const [index, parameter] of parameters.entries()) {
    if (!parameter || typeof parameter !== 'object' ||
        typeof parameter.key !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(parameter.key.trim()) ||
        parameterKeys.has(parameter.key.trim())) {
      return { error: `${index + 1}. GET parametresinin anahtarı geçersiz veya tekrarlı.` };
    }
    if (typeof parameter.label !== 'string' || parameter.label.trim().length > 100 ||
        !['text', 'number', 'date', 'select'].includes(parameter.type || 'text') ||
        (parameter.defaultValue !== undefined && String(parameter.defaultValue).length > 200) ||
        (parameter.required !== undefined && typeof parameter.required !== 'boolean') ||
        (parameter.type === 'select' && (!Array.isArray(parameter.options) || parameter.options.length > 100 ||
          parameter.options.some((option) => !option || typeof option !== 'object' ||
            typeof option.value !== 'string' || typeof option.label !== 'string' ||
            option.value.length > 100 || option.label.length > 100)))) {
      return { error: `${parameter.key} parametresinin tanımı geçersiz.` };
    }
    parameterKeys.add(parameter.key.trim());
  }
  const payloadNames = new Set();
  if (!Array.isArray(payloadOptions) || payloadOptions.length > 30 ||
      payloadOptions.some((option) => {
        const name = option && typeof option.name === 'string' ? option.name.trim() : '';
        const duplicate = payloadNames.has(name);
        if (name) payloadNames.add(name);
        return !option || typeof option !== 'object' || !name || duplicate || name.length > 100 ||
          typeof option.payload !== 'string' || option.payload.length > 20000;
      })) {
    return { error: 'Payload seçenekleri geçersiz veya 30 seçeneği aşıyor.' };
  }
  const active = input.active === undefined ? true : input.active;
  const duplicate = pagePath
    ? getOne(db, 'SELECT id FROM get_request_definitions WHERE page_path = ? AND id <> ?', [pagePath, currentId || 0])
    : null;
  if (name.length > 100) return { error: 'GET istek adı en fazla 100 karakter olabilir.' };
  if (pagePath && !/^\/getistegi\/[A-Za-z0-9_-]+$/.test(pagePath)) {
    return { error: 'Sayfa yolu /getistegi/slug biçiminde olmalıdır; yalnızca harf, rakam, alt çizgi ve tire kullanılabilir.' };
  }
  if (duplicate) return { error: 'Bu sayfa yolu başka bir GET isteğinde kullanılıyor.' };
  if (requestUrl && (!/^https?:\/\/\S+$/i.test(requestUrl) || requestUrl.length > 500)) {
    return { error: 'İstek URL’si http:// veya https:// ile başlayan geçerli bir adres olmalıdır.' };
  }
  if (datasetKey.length > 100 || payload.length > 20000 || requestHeaders.length > 10000) {
    return { error: 'Veri kümesi 100, payload 20.000, başlıklar 10.000 karakter sınırını aşamaz.' };
  }
  if (typeof active !== 'boolean') return { error: 'GET isteği yayın durumu geçersiz.' };
  return {
    item: {
      name, pagePath, requestUrl, datasetKey, payload, requestHeaders, active,
      parameters: parameters.map((parameter, sortOrder) => ({
        key: parameter.key.trim(),
        label: parameter.label.trim() || parameter.key.trim(),
        type: parameter.type || 'text',
        required: Boolean(parameter.required),
        defaultValue: parameter.defaultValue === undefined ? '' : String(parameter.defaultValue),
        options: parameter.type === 'select' ? parameter.options.map((option) => ({
          value: option.value,
          label: option.label,
        })) : [],
        sortOrder,
      })),
      payloadOptions: payloadOptions.map((option, sortOrder) => ({
        name: option.name.trim(),
        payload: option.payload.trim(),
        sortOrder,
      })),
    },
  };
}

function replaceGetRequestParameters(db, definitionId, parameters) {
  db.run('DELETE FROM get_request_parameters WHERE definition_id = ?', [definitionId]);
  parameters.forEach((parameter) => {
    run(db, `INSERT INTO get_request_parameters
      (definition_id, parameter_key, label, parameter_type, required, default_value, sort_order, options_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [
      definitionId, parameter.key, parameter.label, parameter.type,
      parameter.required ? 1 : 0, parameter.defaultValue, parameter.sortOrder, JSON.stringify(parameter.options),
    ]);
  });
}

function replaceGetRequestPayloads(db, definitionId, payloadOptions) {
  db.run('DELETE FROM get_request_payloads WHERE definition_id = ?', [definitionId]);
  payloadOptions.forEach((option) => {
    run(db, `INSERT INTO get_request_payloads
      (definition_id, name, payload, sort_order) VALUES (?, ?, ?, ?)`, [
      definitionId, option.name, option.payload, option.sortOrder,
    ]);
  });
}

app.get('/api/admin/get-requests', requireUser, requireAdmin, (req, res) => {
  res.json({ items: getRequestDefinitionRows(req.db) });
});

app.post('/api/admin/get-requests', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validateGetRequestDefinition(req.body || {}, req.db);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const item = validation.item;
    const isBlank = !item.name && !item.pagePath && !item.requestUrl && !item.datasetKey && !item.payload && !item.requestHeaders && !item.parameters.length;
    if (isBlank && getOne(req.db, `SELECT id FROM get_request_definitions
      WHERE name = '' AND page_path = '' AND request_url = '' AND dataset_key = '' AND payload = '' AND request_headers = ''`)) {
      return res.status(409).json({ error: 'Boş GET taslağı zaten mevcut; onu düzenleyin.' });
    }
    const id = run(req.db, `INSERT INTO get_request_definitions
      (name, page_path, request_url, dataset_key, payload, request_headers, active)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      item.name, item.pagePath, item.requestUrl, item.datasetKey, item.payload, item.requestHeaders, item.active ? 1 : 0,
    ]);
    replaceGetRequestParameters(req.db, id, item.parameters);
    replaceGetRequestPayloads(req.db, id, item.payloadOptions);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'get_request_definition_created', `${id}:${item.name || 'boş taslak'}`);
    saveDatabase(req.db, databasePath);
    res.status(201).json({ item: getRequestDefinitionRows(req.db).find((entry) => entry.id === id) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/get-requests/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'GET isteği kimliği geçersiz.' });
    if (!getOne(req.db, 'SELECT id FROM get_request_definitions WHERE id = ?', [id])) {
      return res.status(404).json({ error: 'GET isteği bulunamadı.' });
    }
    const validation = validateGetRequestDefinition(req.body || {}, req.db, id);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const item = validation.item;
    req.db.run(`UPDATE get_request_definitions
      SET name = ?, page_path = ?, request_url = ?, dataset_key = ?, payload = ?, request_headers = ?, active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`, [
      item.name, item.pagePath, item.requestUrl, item.datasetKey, item.payload, item.requestHeaders, item.active ? 1 : 0, id,
    ]);
    replaceGetRequestParameters(req.db, id, item.parameters);
    replaceGetRequestPayloads(req.db, id, item.payloadOptions);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'get_request_definition_updated', `${id}:${item.name || 'boş taslak'}`);
    saveDatabase(req.db, databasePath);
    res.json({ item: getRequestDefinitionRows(req.db).find((entry) => entry.id === id) });
  } catch (error) { next(error); }
});

app.delete('/api/admin/get-requests/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const item = Number.isInteger(id) ? getOne(req.db, 'SELECT id, name FROM get_request_definitions WHERE id = ?', [id]) : null;
    if (!item) return res.status(404).json({ error: 'GET isteği bulunamadı.' });
    req.db.run('DELETE FROM get_request_definitions WHERE id = ?', [id]);
    ensureGetRequestDefinition(req.db);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'get_request_definition_deleted', `${id}:${item.name || 'boş taslak'}`);
    saveDatabase(req.db, databasePath);
    res.json({ ok: true, items: getRequestDefinitionRows(req.db) });
  } catch (error) { next(error); }
});

app.get('/api/getistegi/definitions', requireUser, (req, res) => {
  res.json({ items: getRequestDefinitionRows(req.db).filter((item) => item.active) });
});

app.get('/api/admin/slides', requireUser, requireAdmin, (req, res) => {
  res.json({ slides: getAll(req.db, `SELECT id, kind, title, summary, display_date AS displayDate, active, created_at AS createdAt
    FROM home_slides ORDER BY id DESC`) });
});

function validateSlide(input = {}) {
  const slide = {
    kind: typeof input.kind === 'string' ? input.kind : '',
    title: typeof input.title === 'string' ? input.title.trim() : '',
    summary: typeof input.summary === 'string' ? input.summary.trim() : '',
    displayDate: typeof input.displayDate === 'string' ? input.displayDate.trim() : '',
    active: input.active === undefined ? true : input.active,
  };
  if (!['announcement', 'event'].includes(slide.kind)) return { error: 'İçerik türü Duyuru veya Etkinlik olmalıdır.' };
  if (!slide.title || slide.title.length > 160) return { error: 'Başlık zorunludur; en fazla 160 karakter olabilir.' };
  if (slide.summary.length > 1200) return { error: 'Açıklama en fazla 1200 karakter olabilir.' };
  if (slide.displayDate.length > 40) return { error: 'Tarih etiketi en fazla 40 karakter olabilir.' };
  if (typeof slide.active !== 'boolean') return { error: 'Yayın durumu geçersiz.' };
  return { slide };
}

app.post('/api/admin/slides', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validateSlide(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { slide } = validation;
    const id = run(req.db, `INSERT INTO home_slides (kind, title, summary, display_date, active, created_by)
      VALUES (?, ?, ?, ?, ?, ?)`, [slide.kind, slide.title, slide.summary, slide.displayDate, slide.active ? 1 : 0, req.auth.user.id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'home_slide_created', `${slide.kind}:${slide.title}`);
    res.status(201).json({ slide: getOne(req.db, `SELECT id, kind, title, summary, display_date AS displayDate, active
      FROM home_slides WHERE id = ?`, [id]) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/slides/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || !getOne(req.db, 'SELECT id FROM home_slides WHERE id = ?', [id])) return res.status(404).json({ error: 'İçerik bulunamadı.' });
    const validation = validateSlide(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { slide } = validation;
    req.db.run(`UPDATE home_slides SET kind = ?, title = ?, summary = ?, display_date = ?, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [slide.kind, slide.title, slide.summary, slide.displayDate, slide.active ? 1 : 0, id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'home_slide_updated', `${slide.kind}:${slide.title}`);
    res.json({ slide: getOne(req.db, `SELECT id, kind, title, summary, display_date AS displayDate, active
      FROM home_slides WHERE id = ?`, [id]) });
  } catch (error) { next(error); }
});

app.delete('/api/admin/slides/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const slide = getOne(req.db, 'SELECT kind, title FROM home_slides WHERE id = ?', [id]);
    if (!slide) return res.status(404).json({ error: 'İçerik bulunamadı.' });
    req.db.run('DELETE FROM home_slides WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'home_slide_deleted', `${slide.kind}:${slide.title}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

function validateTediyeBank(input = {}) {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const sortOrder = input.sortOrder === undefined || input.sortOrder === '' ? 0 : Number(input.sortOrder);
  const active = input.active === undefined ? true : input.active;
  if (!name || name.length > 160) return { error: 'Banka adı zorunludur ve 160 karakteri geçemez.' };
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return { error: 'Sıra numarası 0 ile 9999 arasında olmalıdır.' };
  if (typeof active !== 'boolean') return { error: 'Banka durumu geçersiz.' };
  return { bank: { name, sortOrder, active } };
}
function selectTediyeBank(db, id) {
  return getOne(db, `SELECT id, name, base_name AS baseName, sort_order AS sortOrder, active
    FROM tediye_banks WHERE id = ?`, [id]);
}
app.get('/api/admin/tediye-banks', requireUser, requireAdmin, (req, res) => {
  res.json({ banks: getAll(req.db, `SELECT id, name, base_name AS baseName, sort_order AS sortOrder, active
    FROM tediye_banks ORDER BY sort_order, name COLLATE NOCASE`).map((bank) => ({ ...bank, active: Boolean(bank.active) })) });
});
app.post('/api/admin/tediye-banks', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validateTediyeBank(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { name, sortOrder, active } = validation.bank;
    const id = run(req.db, 'INSERT INTO tediye_banks (name, base_name, sort_order, active) VALUES (?, ?, ?, ?)', [name, name, sortOrder, active ? 1 : 0]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_bank_created', name);
    res.status(201).json({ bank: { ...selectTediyeBank(req.db, id), active } });
  } catch (error) {
    if (String(error.message).includes('idx_tediye_banks_name')) return res.status(409).json({ error: 'Bu banka zaten kayıtlı.' });
    next(error);
  }
});
app.patch('/api/admin/tediye-banks/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = selectTediyeBank(req.db, id);
    if (!existing) return res.status(404).json({ error: 'Banka bulunamadı.' });
    const validation = validateTediyeBank({
      name: req.body?.name ?? existing.name,
      sortOrder: req.body?.sortOrder ?? existing.sortOrder,
      active: req.body?.active ?? existing.active,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { name, sortOrder, active } = validation.bank;
    req.db.run('UPDATE tediye_banks SET name = ?, base_name = ?, sort_order = ?, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [name, name, sortOrder, active ? 1 : 0, id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_bank_updated', `${existing.name}->${name}`);
    res.json({ bank: { ...selectTediyeBank(req.db, id), active } });
  } catch (error) {
    if (String(error.message).includes('idx_tediye_banks_name')) return res.status(409).json({ error: 'Bu banka zaten kayıtlı.' });
    next(error);
  }
});
app.delete('/api/admin/tediye-banks/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = selectTediyeBank(req.db, id);
    if (!existing) return res.status(404).json({ error: 'Banka bulunamadı.' });
    req.db.run('DELETE FROM tediye_banks WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_bank_deleted', existing.name);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

function validateObimAreaName(input) {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 80) return { error: 'Alan adı zorunludur ve 80 karakteri geçemez.' };
  return { name };
}
app.get('/api/admin/obim-areas', requireUser, requireAdmin, (req, res) => {
  const areas = getAll(req.db, `SELECT a.id, a.name, COUNT(m.id) AS machineCount
    FROM obim_machine_areas a
    LEFT JOIN obim_machines m ON m.area = a.name COLLATE NOCASE
    GROUP BY a.id
    ORDER BY a.name COLLATE NOCASE`).map((area) => ({ ...area, machineCount: Number(area.machineCount) || 0 }));
  const machines = getAll(req.db, `SELECT id, machine_no AS machineNo, speed, area
    FROM obim_machines ORDER BY sort_order, machine_no COLLATE NOCASE`);
  res.json({ areas, machines });
});
app.post('/api/admin/obim-areas', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validateObimAreaName(req.body?.name);
    if (validation.error) return res.status(400).json({ error: validation.error });
    const id = run(req.db, 'INSERT INTO obim_machine_areas (name) VALUES (?)', [validation.name]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'obim_machine_area_created', validation.name);
    saveDatabase(req.db, databasePath);
    res.status(201).json({ area: getOne(req.db, 'SELECT id, name FROM obim_machine_areas WHERE id = ?', [id]) });
  } catch (error) {
    if (String(error.message).includes('obim_machine_areas.name')) return res.status(409).json({ error: 'Bu alan adı zaten kayıtlı.' });
    next(error);
  }
});
app.patch('/api/admin/obim-areas/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = getOne(req.db, 'SELECT id, name FROM obim_machine_areas WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Alan bulunamadı.' });
    const validation = validateObimAreaName(req.body?.name);
    if (validation.error) return res.status(400).json({ error: validation.error });
    req.db.run('BEGIN');
    try {
      req.db.run('UPDATE obim_machines SET area = ?, updated_at = CURRENT_TIMESTAMP WHERE area = ? COLLATE NOCASE', [validation.name, existing.name]);
      req.db.run('UPDATE obim_machine_areas SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [validation.name, id]);
      req.db.run('COMMIT');
    } catch (error) {
      req.db.run('ROLLBACK');
      throw error;
    }
    audit(req.db, req.auth.user.id, req.auth.user.username, 'obim_machine_area_updated', `${existing.name}->${validation.name}`);
    saveDatabase(req.db, databasePath);
    res.json({ area: getOne(req.db, 'SELECT id, name FROM obim_machine_areas WHERE id = ?', [id]) });
  } catch (error) {
    if (String(error.message).includes('obim_machine_areas.name')) return res.status(409).json({ error: 'Bu alan adı zaten kayıtlı.' });
    next(error);
  }
});
app.delete('/api/admin/obim-areas/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = getOne(req.db, 'SELECT id, name FROM obim_machine_areas WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Alan bulunamadı.' });
    req.db.run('BEGIN');
    try {
      req.db.run("UPDATE obim_machines SET area = '', updated_at = CURRENT_TIMESTAMP WHERE area = ? COLLATE NOCASE", [existing.name]);
      req.db.run('DELETE FROM obim_machine_areas WHERE id = ?', [id]);
      req.db.run('COMMIT');
    } catch (error) {
      req.db.run('ROLLBACK');
      throw error;
    }
    audit(req.db, req.auth.user.id, req.auth.user.username, 'obim_machine_area_deleted', existing.name);
    saveDatabase(req.db, databasePath);
    res.json({ ok: true });
  } catch (error) { next(error); }
});
app.patch('/api/admin/obim-machines/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const machine = getOne(req.db, 'SELECT id, machine_no AS machineNo, speed, area FROM obim_machines WHERE id = ?', [id]);
    if (!machine) return res.status(404).json({ error: 'Makine bulunamadı.' });
    if (req.body?.area !== undefined && typeof req.body.area !== 'string') return res.status(400).json({ error: 'Makine alanı geçersiz.' });
    const requestedArea = req.body?.area === undefined ? machine.area : req.body.area.trim();
    const area = requestedArea
      ? getOne(req.db, 'SELECT name FROM obim_machine_areas WHERE name = ? COLLATE NOCASE', [requestedArea])
      : null;
    if (requestedArea && !area) return res.status(400).json({ error: 'Seçilen alan kayıtlı değil.' });
    const areaName = area?.name || '';
    const rawSpeed = req.body?.speed === undefined ? machine.speed : req.body.speed;
    let speed = null;
    if (rawSpeed !== null && !(typeof rawSpeed === 'string' && rawSpeed.trim() === '')) {
      if ((typeof rawSpeed !== 'number' && typeof rawSpeed !== 'string') || !Number.isFinite(Number(rawSpeed)) || Number(rawSpeed) < 0) {
        return res.status(400).json({ error: 'Makine hızı sıfır veya daha büyük bir sayı olmalıdır.' });
      }
      speed = Number(rawSpeed);
    }
    req.db.run('UPDATE obim_machines SET area = ?, speed = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [areaName, speed, id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'obim_machine_settings_updated', `${machine.machineNo}:area ${machine.area}->${areaName}, speed ${machine.speed ?? ''}->${speed ?? ''}`);
    saveDatabase(req.db, databasePath);
    res.json({ machine: { ...machine, area: areaName, speed } });
  } catch (error) { next(error); }
});

app.get('/api/admin/tediye-nhf-firms', requireUser, requireAdmin, (req, res) => {
  res.json({ firms: getAll(req.db, 'SELECT id, name, active FROM tediye_nhf_firms ORDER BY id').map((firm) => ({ ...firm, active: Boolean(firm.active) })) });
});
app.patch('/api/admin/tediye-nhf-firms', requireUser, requireAdmin, (req, res, next) => {
  try {
    const firms = Array.isArray(req.body?.firms) ? req.body.firms : [];
    if (firms.length !== 5) return res.status(400).json({ error: 'Beş NHF firma adı birlikte gönderilmelidir.' });
    const names = firms.map((firm) => typeof firm === 'string' ? firm.trim() : '');
    if (names.some((name) => !name || name.length > 120) || new Set(names.map((name) => name.toLocaleLowerCase('tr-TR'))).size !== 5) {
      return res.status(400).json({ error: 'NHF firma adları boş, uzun veya tekrarlı olamaz.' });
    }
    const previous = getAll(req.db, 'SELECT id, name FROM tediye_nhf_firms ORDER BY id');
    req.db.run('BEGIN');
    names.forEach((name, index) => {
      const oldName = previous[index]?.name || '';
      req.db.run('UPDATE tediye_nhf_firms SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [name, index + 1]);
      if (oldName && oldName !== name) {
        req.db.run('UPDATE tediye_nhf_assignments SET firm_name = ?, updated_at = CURRENT_TIMESTAMP WHERE firm_name = ?', [name, oldName]);
      }
    });
    req.db.run('COMMIT');
    audit(req.db, req.auth.user.id, req.auth.user.username, 'tediye_nhf_firms_updated', names.join(', '));
    res.json({ firms: names });
  } catch (error) {
    try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('NHF firma geri alma hatası:', rollbackError); }
    next(error);
  }
});

app.get('/api/admin/overview', requireUser, requireAdmin, (req, res) => {
  const users = getAll(req.db, `SELECT u.id, u.username, u.display_name, u.email, u.phone, u.personnel_no,
      u.gender, u.signature_authority, u.k_sicil, u.unit, u.role, u.active, u.created_at, u.updated_at,
      (SELECT MAX(login_at) FROM user_sessions s WHERE s.user_id = u.id) AS last_login
    FROM users u ORDER BY u.display_name COLLATE NOCASE`);
  const sessions = getAll(req.db, `SELECT s.id, u.username, u.display_name, u.role, s.login_at, s.last_seen_at, s.logout_at, s.expires_at
    FROM user_sessions s JOIN users u ON u.id = s.user_id ORDER BY s.login_at DESC LIMIT 500`);
  const auditLogs = getAll(req.db, `SELECT id, username, event, occurred_at, details FROM audit_log ORDER BY occurred_at DESC, id DESC LIMIT 500`);
  res.json({ users, sessions, auditLogs, roles });
});

const personnelRecordFields = [
  ['birim', 'Birim', 120], ['mudurluk', 'Müdürlük', 120], ['servis', 'Servis', 120], ['unvan', 'Ünvan', 100], ['pozisyon', 'Pozisyon', 100],
  ['kSicil', 'K_Sicil', 50], ['subeKodu', 'ŞubeKodu', 30], ['sicil', 'Sicil', 50], ['ad', 'Ad', 80], ['soyad', 'Soyad', 80],
  ['imzaYetkisi', 'İmza_Yetkisi', 80], ['tcmbEposta', 'Tcmb_eposta', 254], ['adres', 'Adres', 300], ['kanGrubu', 'Kan_Grubu', 20],
  ['kimlikNo', 'Kimlik_No', 20], ['cepTel', 'Cep_Tel', 30], ['dahiliTel', 'Dahili_Tel', 30], ['hariciTel', 'Harici_Tel', 30],
  ['cinsiyet', 'Cinsiyet', 40], ['medeniDurumu', 'Medeni_Durumu', 40],
];
function validatePersonnelRecord(input = {}) {
  const fields = Object.fromEntries(personnelRecordFields.map(([key, label, maxLength]) => {
    const value = typeof input[key] === 'string' ? input[key].trim() : '';
    return [key, { label, maxLength, value }];
  }));
  if (!fields.ad.value || !fields.soyad.value) return { error: 'Ad ve soyad zorunludur.' };
  for (const field of Object.values(fields)) if (field.value.length > field.maxLength) return { error: `${field.label} en fazla ${field.maxLength} karakter olabilir.` };
  if (!['', 'Kadın', 'Erkek', 'Belirtmek istemiyorum'].includes(fields.cinsiyet.value)) return { error: 'Cinsiyet seçimi geçersiz.' };
  if (!['', 'Bekar', 'Evli'].includes(fields.medeniDurumu.value)) return { error: 'Medeni durum seçimi geçersiz.' };
  const active = input.active === undefined ? true : input.active;
  if (typeof active !== 'boolean') return { error: 'Personel durumu geçersiz.' };
  return { values: Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, field.value])), active };
}
function publicPersonnelRecord(row, isAdmin) {
  return {
    id: row.id, birim: row.birim, mudurluk: row.mudurluk, servis: row.servis, unvan: row.unvan, pozisyon: row.pozisyon,
    kSicil: row.k_sicil, subeKodu: row.sube_kodu, sicil: row.sicil, ad: row.ad, soyad: row.soyad,
    imzaYetkisi: row.imza_yetkisi, tcmbEposta: row.tcmb_eposta, adres: row.adres, kanGrubu: row.kan_grubu,
    kimlikNo: isAdmin ? row.kimlik_no : (row.kimlik_no ? `••••••${row.kimlik_no.slice(-4)}` : ''),
    cepTel: row.cep_tel, dahiliTel: row.dahili_tel, hariciTel: row.harici_tel, cinsiyet: row.cinsiyet, medeniDurumu: row.medeni_durumu,
    active: Boolean(row.active), updatedAt: row.updated_at,
  };
}
function selectPersonnelRecord(db, id) {
  return getOne(db, `SELECT id, birim, mudurluk, servis, unvan, pozisyon, k_sicil, sube_kodu, sicil, ad, soyad, imza_yetkisi,
    tcmb_eposta, adres, kan_grubu, kimlik_no, cep_tel, dahili_tel, harici_tel, cinsiyet, medeni_durumu, active, updated_at FROM personnel_records WHERE id = ?`, [id]);
}
function personnelRecordValues(values) {
  return personnelRecordFields.map(([key]) => values[key]);
}
app.get('/api/personnel-records', requireUser, requireMenuPath('/personel-listesi'), (req, res) => {
  const rows = getAll(req.db, `SELECT p.id, p.birim, p.mudurluk, p.servis, p.unvan, p.pozisyon, p.k_sicil, p.sube_kodu, p.sicil, p.ad, p.soyad, p.imza_yetkisi,
    p.tcmb_eposta, p.adres, p.kan_grubu, p.kimlik_no, p.cep_tel, p.dahili_tel, p.harici_tel, p.cinsiyet, p.medeni_durumu, p.active, p.updated_at,
    COALESCE(service_option.sort_order, 9999) AS servis_sort_order,
    COALESCE(position_option.sort_order, 9999) AS pozisyon_sort_order,
    COALESCE(title_option.sort_order, 9999) AS unvan_sort_order
    FROM personnel_records p
    LEFT JOIN personnel_options service_option ON service_option.category = 'servis' AND service_option.value = p.servis COLLATE NOCASE
    LEFT JOIN personnel_options position_option ON position_option.category = 'pozisyon' AND position_option.value = p.pozisyon COLLATE NOCASE
    LEFT JOIN personnel_options title_option ON title_option.category = 'unvan' AND title_option.value = p.unvan COLLATE NOCASE`);
  const sortPreferences = Object.fromEntries(getAll(req.db, 'SELECT category, sort_order AS sortOrder FROM personnel_sort_preferences').map((item) => [item.category, Number(item.sortOrder)]));
  res.json({ records: rows.map((row) => ({
    ...publicPersonnelRecord(row, req.auth.user.role === 'admin'),
    servisSortOrder: Number(row.servis_sort_order) || 9999,
    pozisyonSortOrder: Number(row.pozisyon_sort_order) || 9999,
    unvanSortOrder: Number(row.unvan_sort_order) || 9999,
  })), sortPreferences });
});
app.get('/api/admin/personnel-records', requireUser, requireAdmin, (req, res) => {
  const rows = getAll(req.db, `SELECT id, birim, mudurluk, servis, unvan, pozisyon, k_sicil, sube_kodu, sicil, ad, soyad, imza_yetkisi,
    tcmb_eposta, adres, kan_grubu, kimlik_no, cep_tel, dahili_tel, harici_tel, cinsiyet, medeni_durumu, active, updated_at FROM personnel_records ORDER BY soyad COLLATE NOCASE, ad COLLATE NOCASE`);
  res.json({ records: rows.map((row) => publicPersonnelRecord(row, true)) });
});
app.post('/api/admin/personnel-records', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validatePersonnelRecord(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { values, active } = validation;
    const columns = personnelRecordFields.map(([key]) => ({ kSicil: 'k_sicil', subeKodu: 'sube_kodu', imzaYetkisi: 'imza_yetkisi', tcmbEposta: 'tcmb_eposta', kanGrubu: 'kan_grubu', kimlikNo: 'kimlik_no', cepTel: 'cep_tel', dahiliTel: 'dahili_tel', hariciTel: 'harici_tel', medeniDurumu: 'medeni_durumu' }[key] || key));
    const id = run(req.db, `INSERT INTO personnel_records (${columns.join(', ')}, active) VALUES (${columns.map(() => '?').join(', ')}, ?)`, [...personnelRecordValues(values), active ? 1 : 0]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_record_created', `${values.sicil}:${values.ad} ${values.soyad}`);
    res.status(201).json({ record: publicPersonnelRecord(selectPersonnelRecord(req.db, id), true) });
  } catch (error) {
    if (String(error.message).includes('idx_personnel_records_sicil')) return res.status(409).json({ error: 'Bu sicil numarası zaten kayıtlı.' });
    next(error);
  }
});
app.patch('/api/admin/personnel-records/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = selectPersonnelRecord(req.db, id);
    if (!existing) return res.status(404).json({ error: 'Personel kaydı bulunamadı.' });
    const current = Object.fromEntries(personnelRecordFields.map(([key]) => [key, ({ kSicil: 'k_sicil', subeKodu: 'sube_kodu', imzaYetkisi: 'imza_yetkisi', tcmbEposta: 'tcmb_eposta', kanGrubu: 'kan_grubu', kimlikNo: 'kimlik_no', cepTel: 'cep_tel', dahiliTel: 'dahili_tel', hariciTel: 'harici_tel', medeniDurumu: 'medeni_durumu' }[key] || key)]).map(([key, column]) => [key, existing[column]]));
    const validation = validatePersonnelRecord({ ...current, ...req.body, active: req.body?.active ?? Boolean(existing.active) });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { values, active } = validation;
    const columns = personnelRecordFields.map(([key]) => ({ kSicil: 'k_sicil', subeKodu: 'sube_kodu', imzaYetkisi: 'imza_yetkisi', tcmbEposta: 'tcmb_eposta', kanGrubu: 'kan_grubu', kimlikNo: 'kimlik_no', cepTel: 'cep_tel', dahiliTel: 'dahili_tel', hariciTel: 'harici_tel', medeniDurumu: 'medeni_durumu' }[key] || key));
    req.db.run(`UPDATE personnel_records SET ${columns.map((column) => `${column} = ?`).join(', ')}, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [...personnelRecordValues(values), active ? 1 : 0, id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_record_updated', `${values.sicil}:${values.ad} ${values.soyad}`);
    res.json({ record: publicPersonnelRecord(selectPersonnelRecord(req.db, id), true) });
  } catch (error) {
    if (String(error.message).includes('idx_personnel_records_sicil')) return res.status(409).json({ error: 'Bu sicil numarası zaten kayıtlı.' });
    next(error);
  }
});
app.delete('/api/admin/personnel-records/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = selectPersonnelRecord(req.db, id);
    if (!existing) return res.status(404).json({ error: 'Personel kaydı bulunamadı.' });
    req.db.run('DELETE FROM personnel_records WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_record_deleted', `${existing.sicil}:${existing.ad} ${existing.soyad}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

function validateBanknoteDepot(input = {}) {
  const code = typeof input.code === 'string' ? input.code.trim().toLocaleLowerCase('en-US') : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const address = typeof input.address === 'string' ? input.address.trim() : '';
  const phone = typeof input.phone === 'string' ? input.phone.trim() : '';
  const limitAmount = Number(input.limitAmount);
  const maxOverLimitPercent = Number(input.maxOverLimitPercent);
  const effectiveFrom = typeof input.effectiveFrom === 'string' ? input.effectiveFrom.trim() : '';
  const active = input.active === undefined ? true : Boolean(input.active);
  if (!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(code)) return { error: 'Depo kodu 2–40 karakter olmalı; İngilizce harf, sayı, tire veya alt çizgi kullanın.' };
  if (!name || name.length > 120) return { error: 'Depo adı zorunludur ve 120 karakteri geçemez.' };
  if (address.length > 300 || phone.length > 40) return { error: 'Adres en fazla 300, telefon en fazla 40 karakter olabilir.' };
  if (!Number.isFinite(limitAmount) || limitAmount <= 0 || limitAmount > 1000000000000000) return { error: 'Depo limiti sıfırdan büyük ve geçerli bir tutar olmalıdır.' };
  if (!Number.isFinite(maxOverLimitPercent) || maxOverLimitPercent < 0 || maxOverLimitPercent > 25) return { error: 'Limit aşım oranı %0 ile %25 arasında olmalıdır.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)
    || !validDateParts(Number(effectiveFrom.slice(0, 4)), Number(effectiveFrom.slice(5, 7)), Number(effectiveFrom.slice(8, 10)))) {
    return { error: 'Limit için geçerli bir yürürlük tarihi seçin.' };
  }
  return { values: { code, name, address, phone, limitAmount, maxOverLimitPercent, effectiveFrom, active } };
}

function validateBanknoteAsset(input = {}) {
  const assetTag = typeof input.assetTag === 'string' ? input.assetTag.trim() : '';
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  const category = typeof input.category === 'string' ? input.category.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const serialNo = typeof input.serialNo === 'string' ? input.serialNo.trim() : '';
  const location = typeof input.location === 'string' ? input.location.trim() : '';
  if (!name || name.length > 120) return { error: 'Demirbaş adı zorunludur ve 120 karakteri geçemez.' };
  if (assetTag.length > 80 || category.length > 80 || description.length > 500
    || serialNo.length > 120 || location.length > 120) {
    return { error: 'Demirbaş alanlarından biri izin verilen karakter sınırını aşıyor.' };
  }
  return { values: { assetTag, name, category, description, serialNo, location } };
}

app.get('/api/admin/banknote-depots', requireUser, requireAdmin, (req, res) => {
  const depots = getAll(req.db, `SELECT id, code, name, address, phone, active, updated_at AS updatedAt
    FROM banknote_depots ORDER BY name COLLATE NOCASE, id`).map((depot) => ({
    ...depot,
    active: Boolean(depot.active),
    currentLimit: getBanknoteDepotLimit(req.db, depot.id, currentIstanbulDate()),
    limits: getAll(req.db, `SELECT id, limit_amount AS limitAmount,
      max_over_limit_percent AS maxOverLimitPercent, effective_from AS effectiveFrom
      FROM banknote_depot_limits WHERE depot_id = ? ORDER BY effective_from DESC, id DESC`, [depot.id]),
    personnel: getAll(req.db, `SELECT dp.personnel_id AS personnelId, dp.role_title AS roleTitle,
      dp.sort_order AS sortOrder, p.ad AS firstName, p.soyad AS lastName, p.cep_tel AS mobilePhone,
      p.pozisyon AS position
      FROM banknote_depot_personnel dp
      JOIN personnel_records p ON p.id = dp.personnel_id
      WHERE dp.depot_id = ?
      ORDER BY dp.sort_order, p.soyad COLLATE NOCASE, p.ad COLLATE NOCASE`, [depot.id]),
    assets: getAll(req.db, `SELECT id, asset_tag AS assetTag, name, category, description,
      serial_no AS serialNo, location, active
      FROM banknote_depot_assets WHERE depot_id = ? ORDER BY active DESC, category COLLATE NOCASE, name COLLATE NOCASE`, [depot.id])
      .map((asset) => ({ ...asset, active: Boolean(asset.active) })),
    recordCount: Number(getOne(req.db, 'SELECT COUNT(*) AS count FROM banknote_daily_records WHERE depot_id = ?', [depot.id]).count),
  }));
  const personnelOptions = getAll(req.db, `SELECT id, ad AS firstName, soyad AS lastName,
    cep_tel AS mobilePhone, pozisyon AS position
    FROM personnel_records WHERE active = 1 ORDER BY soyad COLLATE NOCASE, ad COLLATE NOCASE`);
  res.json({ depots, personnelOptions });
});

app.post('/api/admin/banknote-depots', requireUser, requireAdmin, (req, res, next) => {
  let transactionStarted = false;
  try {
    const validation = validateBanknoteDepot(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const values = validation.values;
    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    const depotId = run(req.db, `INSERT INTO banknote_depots (code, name, address, phone, active)
      VALUES (?, ?, ?, ?, ?)`, [values.code, values.name, values.address, values.phone, values.active ? 1 : 0]);
    run(req.db, `INSERT INTO banknote_depot_limits
      (depot_id, limit_amount, max_over_limit_percent, effective_from, updated_by)
      VALUES (?, ?, ?, ?, ?)`, [
      depotId, values.limitAmount, values.maxOverLimitPercent, values.effectiveFrom, req.auth.user.id,
    ]);
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [req.auth.user.id, req.auth.user.username, 'banknote_depot_created', `${values.code}:${values.name}`]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.status(201).json({ id: depotId, message: 'Depo kaydedildi.' });
  } catch (error) {
    if (transactionStarted) req.db.run('ROLLBACK');
    if (String(error.message).includes('banknote_depots.code')) return res.status(409).json({ error: 'Bu depo kodu zaten kullanılıyor.' });
    next(error);
  }
});

app.patch('/api/admin/banknote-depots/:id', requireUser, requireAdmin, (req, res, next) => {
  let transactionStarted = false;
  try {
    const depotId = Number(req.params.id);
    const existing = Number.isInteger(depotId)
      ? getOne(req.db, 'SELECT id, code, name, address, phone, active FROM banknote_depots WHERE id = ?', [depotId])
      : null;
    if (!existing) return res.status(404).json({ error: 'Depo bulunamadı.' });
    const currentLimit = getBanknoteDepotLimit(req.db, depotId, currentIstanbulDate());
    const validation = validateBanknoteDepot({
      code: existing.code,
      name: existing.name,
      address: existing.address,
      phone: existing.phone,
      active: Boolean(existing.active),
      limitAmount: currentLimit?.limitAmount,
      maxOverLimitPercent: currentLimit?.maxOverLimitPercent,
      effectiveFrom: currentLimit?.effectiveFrom,
      ...req.body,
    });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const values = validation.values;
    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    req.db.run(`UPDATE banknote_depots
      SET code = ?, name = ?, address = ?, phone = ?, active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`, [values.code, values.name, values.address, values.phone, values.active ? 1 : 0, depotId]);
    req.db.run(`INSERT INTO banknote_depot_limits
      (depot_id, limit_amount, max_over_limit_percent, effective_from, updated_by)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(depot_id, effective_from) DO UPDATE SET
        limit_amount = excluded.limit_amount,
        max_over_limit_percent = excluded.max_over_limit_percent,
        updated_by = excluded.updated_by`, [
      depotId, values.limitAmount, values.maxOverLimitPercent, values.effectiveFrom, req.auth.user.id,
    ]);
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [
      req.auth.user.id, req.auth.user.username, 'banknote_depot_updated', `${values.code}:${values.name}; limit:${values.limitAmount}@${values.effectiveFrom}`,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    res.json({ message: 'Depo ve limit bilgileri kaydedildi.' });
  } catch (error) {
    if (transactionStarted) req.db.run('ROLLBACK');
    if (String(error.message).includes('banknote_depots.code')) return res.status(409).json({ error: 'Bu depo kodu zaten kullanılıyor.' });
    next(error);
  }
});

app.post('/api/admin/banknote-depots/:id/personnel', requireUser, requireAdmin, (req, res, next) => {
  try {
    const depotId = Number(req.params.id);
    const personnelId = Number(req.body?.personnelId);
    const roleTitle = typeof req.body?.roleTitle === 'string' ? req.body.roleTitle.trim() : '';
    const sortOrder = Number(req.body?.sortOrder ?? 0);
    if (!Number.isInteger(depotId) || !getOne(req.db, 'SELECT id FROM banknote_depots WHERE id = ?', [depotId])) {
      return res.status(404).json({ error: 'Depo bulunamadı.' });
    }
    if (!Number.isInteger(personnelId) || !getOne(req.db, 'SELECT id FROM personnel_records WHERE id = ? AND active = 1', [personnelId])) {
      return res.status(400).json({ error: 'Etkin personel kaydı seçin.' });
    }
    if (roleTitle.length > 100 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) {
      return res.status(400).json({ error: 'Görev en fazla 100 karakter, sıra 0 ile 9999 arasında olmalıdır.' });
    }
    run(req.db, `INSERT INTO banknote_depot_personnel (depot_id, personnel_id, role_title, sort_order)
      VALUES (?, ?, ?, ?)`, [depotId, personnelId, roleTitle, sortOrder]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'banknote_depot_personnel_added', `${depotId}:${personnelId}`);
    res.status(201).json({ message: 'Personel depoya eklendi.' });
  } catch (error) {
    if (String(error.message).includes('banknote_depot_personnel.depot_id')) return res.status(409).json({ error: 'Bu personel zaten depoya atanmış.' });
    next(error);
  }
});

app.delete('/api/admin/banknote-depots/:id/personnel/:personnelId', requireUser, requireAdmin, (req, res, next) => {
  try {
    const depotId = Number(req.params.id);
    const personnelId = Number(req.params.personnelId);
    const existing = getOne(req.db, `SELECT 1 AS linked FROM banknote_depot_personnel
      WHERE depot_id = ? AND personnel_id = ?`, [depotId, personnelId]);
    if (!existing) return res.status(404).json({ error: 'Depo-personel ilişkisi bulunamadı.' });
    req.db.run('DELETE FROM banknote_depot_personnel WHERE depot_id = ? AND personnel_id = ?', [depotId, personnelId]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'banknote_depot_personnel_removed', `${depotId}:${personnelId}`);
    res.json({ message: 'Personel depo ilişkisinden çıkarıldı.' });
  } catch (error) { next(error); }
});

app.post('/api/admin/banknote-depots/:id/assets', requireUser, requireAdmin, (req, res, next) => {
  try {
    const depotId = Number(req.params.id);
    if (!Number.isInteger(depotId) || !getOne(req.db, 'SELECT id FROM banknote_depots WHERE id = ?', [depotId])) {
      return res.status(404).json({ error: 'Depo bulunamadı.' });
    }
    const validation = validateBanknoteAsset(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const asset = validation.values;
    const id = run(req.db, `INSERT INTO banknote_depot_assets
      (depot_id, asset_tag, name, category, description, serial_no, location)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, [
      depotId, asset.assetTag, asset.name, asset.category, asset.description, asset.serialNo, asset.location,
    ]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'banknote_depot_asset_created', `${depotId}:${asset.name}`);
    res.status(201).json({ id, message: 'Demirbaş kaydedildi.' });
  } catch (error) { next(error); }
});

app.patch('/api/admin/banknote-depots/:id/assets/:assetId', requireUser, requireAdmin, (req, res, next) => {
  try {
    const depotId = Number(req.params.id);
    const assetId = Number(req.params.assetId);
    const existing = getOne(req.db, `SELECT id, asset_tag AS assetTag, name, category,
      description, serial_no AS serialNo, location, active
      FROM banknote_depot_assets WHERE id = ? AND depot_id = ?`, [assetId, depotId]);
    if (!existing) return res.status(404).json({ error: 'Demirbaş bulunamadı.' });
    const validation = validateBanknoteAsset({ ...existing, ...req.body });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const asset = validation.values;
    const active = req.body?.active === undefined ? Boolean(existing.active) : Boolean(req.body.active);
    req.db.run(`UPDATE banknote_depot_assets SET asset_tag = ?, name = ?, category = ?,
      description = ?, serial_no = ?, location = ?, active = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND depot_id = ?`, [
      asset.assetTag, asset.name, asset.category, asset.description, asset.serialNo, asset.location,
      active ? 1 : 0, assetId, depotId,
    ]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'banknote_depot_asset_updated', `${depotId}:${assetId}:${asset.name}`);
    res.json({ message: 'Demirbaş bilgileri kaydedildi.' });
  } catch (error) { next(error); }
});

app.post('/api/admin/banknote-depots/:id/import', requireUser, requireAdmin, (req, res, next) => {
  let transactionStarted = false;
  try {
    const depotId = Number(req.params.id);
    const depot = Number.isInteger(depotId)
      ? getOne(req.db, 'SELECT id, code FROM banknote_depots WHERE id = ? AND active = 1', [depotId])
      : null;
    if (!depot) return res.status(404).json({ error: 'Etkin depo bulunamadı.' });
    const sourceFile = typeof req.body?.sourceFile === 'string' ? req.body.sourceFile.trim().split(/[\\/]/).pop() : '';
    const records = req.body?.records;
    if (!/\.(xlsx|xlsm)$/i.test(sourceFile)) return res.status(400).json({ error: 'Kaynak dosya .xlsx veya .xlsm olmalıdır.' });
    if (!Array.isArray(records) || records.length < 1 || records.length > 1000) {
      return res.status(400).json({ error: 'Bir aktarımda 1 ile 1.000 arasında günlük kayıt bulunmalıdır.' });
    }
    const dates = new Set();
    const sourceRows = new Set();
    const normalizedRecords = [];
    const optionalAmounts = [
      'inboundGroup', 'outboundGroup', 'cleanOpening', 'cleanPaid', 'cleanClosing',
      'dirtyReceived', 'dirtyPaid', 'dirtyClosing', 'totalStock', 'depotLimitAmount', 'remainingLimit',
    ];
    const signedAmounts = new Set(['cleanOpening', 'cleanClosing', 'remainingLimit']);
    for (const [index, record] of records.entries()) {
      const reportDate = typeof record?.reportDate === 'string' ? record.reportDate.trim() : '';
      const year = reportDate.slice(0, 4);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(reportDate)
        || !validDateParts(Number(year), Number(reportDate.slice(5, 7)), Number(reportDate.slice(8, 10)))
        || !['2025', '2026'].includes(year)
        || String(record?.sheetName) !== year) {
        return res.status(400).json({ error: `${index + 1}. satırda tarih ile 2025/2026 çalışma sayfası uyuşmuyor.` });
      }
      const sourceRow = Number(record?.sourceRow);
      if (!Number.isInteger(sourceRow) || sourceRow < 4) {
        return res.status(400).json({ error: `${index + 1}. satırda Excel kaynak satır numarası geçersiz.` });
      }
      const sourceKey = `${year}:${sourceRow}`;
      if (sourceRows.has(sourceKey)) return res.status(400).json({ error: `${year} sayfasındaki ${sourceRow}. kaynak satır birden fazla aktarılıyor.` });
      sourceRows.add(sourceKey);
      dates.add(reportDate);
      const amount = (key, required = false, allowNegative = false) => {
        const value = record[key];
        if (value === null || value === undefined || value === '') return required ? 0 : null;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || Math.abs(parsed) > 1000000000000000 || (!allowNegative && parsed < 0)) {
          throw new Error(`${index + 1}. satırdaki ${key} tutarı geçersiz.`);
        }
        return parsed;
      };
      try {
        const values = Object.fromEntries(optionalAmounts.map((key) => [key, amount(key, false, signedAmounts.has(key))]));
        normalizedRecords.push({
          reportDate,
          sourceRow,
          sheetName: year,
          dailyTediye: -Math.abs(amount('dailyTediye', true, true)),
          dailyTahsilat: Math.abs(amount('dailyTahsilat', true, true)),
          ...values,
        });
      } catch (error) {
        return res.status(400).json({ error: error.message });
      }
    }
    const duplicates = [...dates].filter((reportDate) =>
      getOne(req.db, 'SELECT id FROM banknote_daily_records WHERE depot_id = ? AND report_date = ?', [depotId, reportDate]));
    if (duplicates.length) {
      return res.status(409).json({
        error: `Aktarım yapılmadı; bu depoda şu tarihler için kayıt zaten var: ${duplicates.slice(0, 10).join(', ')}${duplicates.length > 10 ? ', …' : ''}.`,
      });
    }

    req.db.run('BEGIN IMMEDIATE');
    transactionStarted = true;
    normalizedRecords.forEach((record) => {
      run(req.db, `INSERT INTO banknote_daily_records (
        depot_id, report_date, source_row, daily_tediye, daily_tahsilat, inbound_group, outbound_group,
        clean_opening, clean_paid, clean_closing, dirty_received, dirty_paid, dirty_closing,
        total_stock, depot_limit_amount, remaining_limit, source_file, source_sheet, imported_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
        depotId, record.reportDate, record.sourceRow, record.dailyTediye, record.dailyTahsilat,
        record.inboundGroup, record.outboundGroup, record.cleanOpening, record.cleanPaid,
        record.cleanClosing, record.dirtyReceived, record.dirtyPaid, record.dirtyClosing,
        record.totalStock, record.depotLimitAmount, record.remainingLimit,
        sourceFile, record.sheetName, req.auth.user.id,
      ]);
    });
    run(req.db, `INSERT INTO audit_log (user_id, username, event, details)
      VALUES (?, ?, ?, ?)`, [
      req.auth.user.id, req.auth.user.username, 'banknote_depot_history_imported',
      `${depot.code}:${sourceFile}:${normalizedRecords.length} rows`,
    ]);
    req.db.run('COMMIT');
    transactionStarted = false;
    saveDatabase(req.db, databasePath);
    const years = Object.fromEntries(['2025', '2026'].map((year) => [
      year, normalizedRecords.filter((record) => record.sheetName === year).length,
    ]));
    res.status(201).json({
      importedCount: normalizedRecords.length,
      years,
      message: `${normalizedRecords.length} günlük kayıt aktarıldı (2025: ${years['2025']}, 2026: ${years['2026']}).`,
    });
  } catch (error) {
    if (transactionStarted) {
      try { req.db.run('ROLLBACK'); } catch (rollbackError) { console.error('Depo geçmişi aktarımı geri alınamadı:', rollbackError); }
    }
    if (String(error.message).includes('UNIQUE constraint failed: banknote_daily_records.depot_id, banknote_daily_records.report_date')) {
      return res.status(409).json({ error: 'Aktarım sırasında tarih çakışması oluştu; hiçbir kayıt kaydedilmedi.' });
    }
    next(error);
  }
});

const personnelOptionColumns = { birim: 'birim', mudurluk: 'mudurluk', unvan: 'unvan', pozisyon: 'pozisyon', servis: 'servis' };
function validatePersonnelOption(input = {}) {
  const category = typeof input.category === 'string' ? input.category : '';
  const value = typeof input.value === 'string' ? input.value.trim() : '';
  const sortOrder = ['unvan', 'pozisyon', 'servis'].includes(category) ? Number(input.sortOrder ?? 0) : 0;
  if (!Object.hasOwn(personnelOptionColumns, category)) return { error: 'Liste türü geçersiz.' };
  if (!value || value.length > 120) return { error: 'Seçenek adı zorunludur ve 120 karakteri geçemez.' };
  if (!Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 9999) return { error: 'Sıra 0 ile 9999 arasında bir tam sayı olmalıdır.' };
  return { category, value, sortOrder };
}
app.get('/api/admin/personnel-options', requireUser, requireAdmin, (req, res) => {
  const options = getAll(req.db, 'SELECT id, category, value, sort_order AS sortOrder FROM personnel_options ORDER BY category, CASE WHEN category IN (?, ?, ?) AND sort_order > 0 THEN 0 ELSE 1 END, CASE WHEN category IN (?, ?, ?) THEN sort_order * -1 ELSE sort_order END, value COLLATE NOCASE', ['unvan', 'pozisyon', 'servis', 'unvan', 'pozisyon', 'servis']).map((option) => {
    const column = personnelOptionColumns[option.category];
    return { ...option, usage: Number(getOne(req.db, `SELECT COUNT(*) AS count FROM personnel_records WHERE ${column} = ?`, [option.value]).count) };
  });
  res.json({ options });
});
app.get('/api/admin/personnel-sort-preferences', requireUser, requireAdmin, (req, res) => {
  const preferences = getAll(req.db, 'SELECT category, sort_order AS sortOrder FROM personnel_sort_preferences ORDER BY sort_order');
  res.json({ preferences });
});
app.patch('/api/admin/personnel-sort-preferences', requireUser, requireAdmin, (req, res, next) => {
  try {
    const preferences = Array.isArray(req.body?.preferences) ? req.body.preferences : [];
    const categories = ['servis', 'pozisyon', 'unvan'];
    const values = Object.fromEntries(preferences.map((item) => [item.category, Number(item.sortOrder)]));
    if (categories.some((category) => !Number.isInteger(values[category]) || values[category] < 1 || values[category] > 3)
      || new Set(categories.map((category) => values[category])).size !== categories.length) {
      return res.status(400).json({ error: 'Sıralama öncelikleri 1, 2 ve 3 değerlerini birer kez kullanmalıdır.' });
    }
    categories.forEach((category) => req.db.run('UPDATE personnel_sort_preferences SET sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE category = ?', [values[category], category]));
    res.json({ preferences: getAll(req.db, 'SELECT category, sort_order AS sortOrder FROM personnel_sort_preferences ORDER BY sort_order') });
  } catch (error) { next(error); }
});
app.post('/api/admin/personnel-options', requireUser, requireAdmin, (req, res, next) => {
  try {
    const validation = validatePersonnelOption(req.body || {});
    if (validation.error) return res.status(400).json({ error: validation.error });
    const id = run(req.db, 'INSERT INTO personnel_options (category, value, sort_order) VALUES (?, ?, ?)', [validation.category, validation.value, validation.sortOrder]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_option_created', `${validation.category}:${validation.value}`);
    res.status(201).json({ option: getOne(req.db, 'SELECT id, category, value, sort_order AS sortOrder FROM personnel_options WHERE id = ?', [id]) });
  } catch (error) {
    if (String(error.message).includes('personnel_options.category')) return res.status(409).json({ error: 'Bu seçenek bu listede zaten var.' });
    next(error);
  }
});
app.patch('/api/admin/personnel-options/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = getOne(req.db, 'SELECT id, category, value FROM personnel_options WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Liste seçeneği bulunamadı.' });
    const validation = validatePersonnelOption({ category: existing.category, value: req.body?.value, sortOrder: req.body?.sortOrder });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const column = personnelOptionColumns[existing.category];
    req.db.run('UPDATE personnel_options SET value = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [validation.value, validation.sortOrder, id]);
    if (existing.value !== validation.value) req.db.run(`UPDATE personnel_records SET ${column} = ?, updated_at = CURRENT_TIMESTAMP WHERE ${column} = ?`, [validation.value, existing.value]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_option_updated', `${existing.category}:${existing.value}->${validation.value}`);
    res.json({ option: getOne(req.db, 'SELECT id, category, value, sort_order AS sortOrder FROM personnel_options WHERE id = ?', [id]) });
  } catch (error) {
    if (String(error.message).includes('personnel_options.category')) return res.status(409).json({ error: 'Bu seçenek bu listede zaten var.' });
    next(error);
  }
});
app.delete('/api/admin/personnel-options/:id', requireUser, requireAdmin, (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = getOne(req.db, 'SELECT id, category, value FROM personnel_options WHERE id = ?', [id]);
    if (!existing) return res.status(404).json({ error: 'Liste seçeneği bulunamadı.' });
    const column = personnelOptionColumns[existing.category];
    const usage = Number(getOne(req.db, `SELECT COUNT(*) AS count FROM personnel_records WHERE ${column} = ?`, [existing.value]).count);
    if (usage) return res.status(409).json({ error: `Bu seçenek ${usage} personel kaydında kullanılıyor. Önce ilgili kayıtları güncelleyin.` });
    req.db.run('DELETE FROM personnel_options WHERE id = ?', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'personnel_option_deleted', `${existing.category}:${existing.value}`);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post('/api/admin/users', requireUser, requireAdmin, async (req, res, next) => {
  try {
    const validation = validateUserFields(req.body || {}, { passwordRequired: true });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { fields } = validation;
    const passwordHash = await hashPassword(fields.password);
    const id = run(req.db, `INSERT INTO users
      (username, display_name, email, phone, personnel_no, gender, signature_authority, k_sicil, unit, password_hash, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [fields.username, fields.displayName, fields.email, fields.phone, fields.personnelNo || null, fields.gender, fields.signatureAuthority, fields.kSicil, fields.unit, passwordHash, fields.role]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'user_created', `${fields.username}:${fields.role}`);
    res.status(201).json({ user: publicUser(getOne(req.db, 'SELECT * FROM users WHERE id = ?', [id])) });
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Kullanıcı adı veya personel sicil no zaten kayıtlı.' });
    next(error);
  }
});

app.patch('/api/admin/users/:id', requireUser, requireAdmin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const user = getOne(req.db, 'SELECT * FROM users WHERE id = ?', [id]);
    if (!user) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    const body = req.body || {};
    const validation = validateUserFields({
      username: body.username ?? user.username,
      displayName: body.displayName ?? user.display_name,
      email: body.email ?? user.email,
      phone: body.phone ?? user.phone,
      personnelNo: body.personnelNo ?? user.personnel_no ?? '',
      gender: body.gender ?? user.gender,
      signatureAuthority: body.signatureAuthority ?? user.signature_authority,
      kSicil: body.kSicil ?? user.k_sicil,
      unit: body.unit ?? user.unit,
      role: body.role ?? user.role,
      password: body.password ?? '',
    });
    if (validation.error) return res.status(400).json({ error: validation.error });
    const { fields } = validation;
    const role = fields.role;
    const active = req.body?.active === undefined ? Boolean(user.active) : req.body.active;
    if (typeof active !== 'boolean') return res.status(400).json({ error: 'Etkinlik değeri geçersiz.' });
    if (id === req.auth.user.id && (!active || role !== 'admin')) return res.status(400).json({ error: 'Kendi admin hesabınızı devre dışı bırakamaz veya rolünü değiştiremezsiniz.' });
    if (user.role === 'admin' && (role !== 'admin' || !active)) {
      const otherAdmins = getOne(req.db, "SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", [id]).count;
      if (!otherAdmins) return res.status(400).json({ error: 'Sistemde en az bir etkin admin kalmalıdır.' });
    }
    const passwordHash = fields.password ? await hashPassword(fields.password) : user.password_hash;
    req.db.run(`UPDATE users SET username = ?, display_name = ?, email = ?, phone = ?, personnel_no = ?, gender = ?,
      signature_authority = ?, k_sicil = ?, unit = ?, password_hash = ?, role = ?, active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [fields.username, fields.displayName, fields.email, fields.phone, fields.personnelNo || null, fields.gender, fields.signatureAuthority, fields.kSicil, fields.unit, passwordHash, role, active ? 1 : 0, id]);
    if (!active) req.db.run('UPDATE user_sessions SET logout_at = CURRENT_TIMESTAMP WHERE user_id = ? AND logout_at IS NULL', [id]);
    audit(req.db, req.auth.user.id, req.auth.user.username, 'user_updated', `${user.username}:${role}:${active ? 'active' : 'disabled'}`);
    res.json({ user: publicUser(getOne(req.db, 'SELECT * FROM users WHERE id = ?', [id])) });
  } catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed')) return res.status(409).json({ error: 'Kullanıcı adı veya personel sicil no zaten kayıtlı.' });
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: 'Sunucu hatası oluştu.' });
});

databaseReady.then((db) => {
  app.listen(port, host, () => {
    console.log(`Kasa Vaziyeti sunucusu http://${host}:${port} adresinde çalışıyor.`);
    console.log(`SQLite veritabanı: ${databasePath}`);
    if (!getOne(db, "SELECT id FROM users WHERE role = 'admin'")) {
      console.warn('İlk admin hesabını sunucu bilgisayarında http://localhost:3000/setup adresinden oluşturun.');
    }
  });
}).catch((error) => {
  console.error('SQLite veritabanı başlatılamadı:', error);
  process.exitCode = 1;
});

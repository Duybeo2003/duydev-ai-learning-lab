-- Máy chủ đồng bộ của Duy Dev — AI Learning Lab (M6). Một người dùng; dữ liệu học lưu theo từng bản ghi.
-- rev: bộ đếm tăng mỗi lần đẩy dữ liệu; máy khác kéo về các bản ghi có rev lớn hơn mốc của mình.

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
INSERT OR IGNORE INTO meta (key, value) VALUES ('rev', 0);

-- Mỗi thực thể (ghi chú, chủ đề, skill…) là một dòng. body = JSON của thực thể; deleted = 1 là bản ghi xóa vĩnh viễn.
-- Ghi đè theo updated_at (bản mới hơn thắng), giống quy tắc hợp nhất sao lưu.
CREATE TABLE IF NOT EXISTS records (
  collection TEXT NOT NULL,
  id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  updated_at TEXT NOT NULL,
  deleted INTEGER NOT NULL DEFAULT 0,
  body TEXT NOT NULL,
  PRIMARY KEY (collection, id)
);
CREATE INDEX IF NOT EXISTS records_by_rev ON records (rev, collection, id);

-- Ảnh trong ghi chú: D1 giới hạn mỗi dòng 2 MB nên ảnh được chia thành nhiều mảnh.
CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  size INTEGER NOT NULL,
  chunks INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS asset_chunks (
  id TEXT NOT NULL,
  idx INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (id, idx)
);

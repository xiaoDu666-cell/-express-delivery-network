import fs from 'node:fs';
import path from 'node:path';

/** 读取状态文件；不存在或损坏时返回 null（回退到演示数据） */
export function loadState(file) {
  try {
    if (!fs.existsSync(file)) return null;
    const text = fs.readFileSync(file, 'utf8');
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.stations)) return null;
    return data;
  } catch (error) {
    console.warn('[persist] 读取状态失败，使用演示数据：', error.message);
    return null;
  }
}

/** 原子写入：先写临时文件再重命名，避免断电/异常导致的半截 JSON */
export function saveState(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

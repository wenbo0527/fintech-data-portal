import assert from 'node:assert/strict'
import test from 'node:test'
import { DELIMITER_PRESETS, parseDelimitedText, splitLine } from '../import-tasks'
import {
  MAX_CUSTOM_DELIMITER_LEN,
  buildDelimitedText,
  validateCustomDelimiter
} from '../../unified-query/delimiter'

test('导入解析支持与导出一致的多字符分隔串', () => {
  assert.deepEqual(
    DELIMITER_PRESETS.map(d => d.value),
    [',', '\t', '__custom__']
  )
  assert.equal(MAX_CUSTOM_DELIMITER_LEN, 3)
  assert.equal(validateCustomDelimiter('||'), null)
  assert.deepEqual(splitLine('a||b||c', '||'), ['a', 'b', 'c'])
  assert.deepEqual(splitLine('a,b,c', ','), ['a', 'b', 'c'])

  const quote = String.fromCharCode(34)
  assert.deepEqual(splitLine(`${quote}a||x${quote}||b`, '||'), ['a||x', 'b'])
})

test('导出文件可回环导入且 BOM 不污染首列表头', () => {
  const text = buildDelimitedText(
    [
      { title: 'a', dataIndex: 'a' },
      { title: 'b', dataIndex: 'b' }
    ],
    [
      { a: 'x', b: 'y' },
      { a: '1', b: '2' }
    ],
    '||'
  )
  const decoded = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const parsed = parseDelimitedText(decoded, '||', true)

  assert.equal(parsed.columns.length, 2)
  assert.equal(parsed.columns[0].name, 'a')
  assert.equal(parsed.totalRows, 2)
})

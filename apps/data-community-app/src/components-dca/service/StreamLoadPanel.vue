<template>
  <div class="sl-panel">
    <a-alert type="info" show-icon class="sl-panel__lead">
      {{ lead }}
    </a-alert>

    <a-collapse :bordered="false" :default-active-key="['req']">
      <a-collapse-item key="req" header="StreamLoad 请求(PUT · HTTP)">
        <div class="sl-endpoint">
          <a-tag size="small" color="arcoblue">{{ request.method }}</a-tag>
          <code class="sl-url">{{ request.url }}</code>
          <a-button size="mini" @click="copy(request.curl)">复制 curl</a-button>
        </div>
        <a-table
          :columns="headerColumns"
          :data="request.headers"
          :pagination="false"
          size="mini"
          row-key="name"
          :bordered="false"
        >
          <template #name="{ record }"><code class="sl-key">{{ record.name }}</code></template>
          <template #value="{ record }"><span class="sl-val">{{ record.value }}</span></template>
        </a-table>
        <div class="sl-hint">{{ request.bodyHint }}</div>
        <pre class="sl-code">{{ request.curl }}</pre>
      </a-collapse-item>

      <a-collapse-item key="plan" :header="`分批计划(${plan.length} 批)`">
        <a-table
          :columns="planColumns"
          :data="plan"
          :pagination="false"
          size="mini"
          row-key="index"
          :bordered="false"
        />
        <div class="sl-hint">
          单批上限 {{ batchBytesLabel }} / {{ STREAM_LOAD_BATCH_ROWS.toLocaleString() }} 行;超过即拆批,
          每批一个独立 label,任一批失败整体回滚。
        </div>
      </a-collapse-item>

      <a-collapse-item v-if="batches && batches.length" key="resp" :header="`FE 响应(${batches.length} 批)`">
        <a-table
          :columns="batchColumns"
          :data="batches"
          :pagination="false"
          size="mini"
          row-key="index"
          :bordered="false"
        >
          <template #status="{ record }">
            <a-tag size="small" :color="statusMeta(record.response.Status).color">
              {{ statusMeta(record.response.Status).text }}
            </a-tag>
          </template>
          <template #rows="{ record }">
            {{ record.response.NumberLoadedRows.toLocaleString() }} /
            {{ record.response.NumberTotalRows.toLocaleString() }}
          </template>
          <template #filtered="{ record }">{{ record.response.NumberFilteredRows.toLocaleString() }}</template>
          <template #errorUrl="{ record }">
            <a-link v-if="record.response.ErrorURL" @click="copy(record.response.ErrorURL)">复制地址</a-link>
            <span v-else class="sl-hint">—</span>
          </template>
        </a-table>
        <div class="sl-hint">
          ErrorURL 是 FE 下发的错误行明细地址(含被过滤行原文与原因),生产环境可直接 curl 拉取。
        </div>
      </a-collapse-item>
    </a-collapse>
  </div>
</template>

<script setup lang="ts">
/**
 * StreamLoad 请求 / 批次 / 响应展示面板
 *
 * 两处复用:
 *   1. 导入配置页「⑥ StreamLoad 请求预览」——保存前就能看到真实会发出的 PUT 请求
 *   2. 导入任务详情抽屉——回放本次 run 的快照请求与每批 FE 响应
 *
 * 只做展示与复制,不发任何 HTTP 请求。
 */
import { computed } from 'vue'
import { Message } from '@arco-design/web-vue'
import { STREAM_LOAD_BATCH_BYTES, STREAM_LOAD_BATCH_ROWS, STREAM_LOAD_STATUS_META, splitRowsIntoBatches } from '@/mock/service/stream-load'
import type {
  StreamLoadBatch,
  StreamLoadConfig,
  StreamLoadRequest,
  StreamLoadStatus
} from '@/mock/service/import-tasks-types'

const props = withDefaults(
  defineProps<{
    request: StreamLoadRequest
    config: StreamLoadConfig
    /** 已执行的批次结果(详情抽屉用;配置页不传) */
    batches?: StreamLoadBatch[]
    /** 顶部说明文案 */
    lead?: string
  }>(),
  {
    batches: undefined,
    lead: '以下为按 Doris StreamLoad 协议拼出的真实请求结构;password 以占位符展示,不会落库。'
  }
)

const headerColumns = [
  { title: '请求头', dataIndex: 'name', slotName: 'name', width: 190 },
  { title: '值', dataIndex: 'value', slotName: 'value' }
]

const planColumns = [
  { title: '批次', dataIndex: 'index', width: 70 },
  { title: 'label', dataIndex: 'label' },
  { title: '计划行数', dataIndex: 'rows' },
  { title: '预计字节', dataIndex: 'bytes' }
]

const batchColumns = [
  { title: '批次', dataIndex: 'index', width: 64 },
  { title: 'label', dataIndex: 'label' },
  { title: '状态', dataIndex: 'status', slotName: 'status', width: 130 },
  { title: '写入 / 读取行', dataIndex: 'rows', slotName: 'rows', width: 150 },
  { title: '过滤行', dataIndex: 'filtered', slotName: 'filtered', width: 100 },
  { title: '错误行明细', dataIndex: 'errorUrl', slotName: 'errorUrl', width: 100 }
]

/** 预览用 label:把首个 label 的批次序号替换成第 i 批 */
function labelFor(base: string, i: number): string {
  return base.replace(/-\d+$/, `-${i}`)
}

/** 分批计划:有实际批次时以批次快照为准(含真实 label 与行数),否则按配置估算 */
const plan = computed(() => {
  const cfg = props.config
  const actual = props.batches ?? []
  const rows = actual.length
    ? actual.map(b => b.rowsRead)
    : splitRowsIntoBatches(cfg.rowsTotal, cfg.batches)
  return rows.map((r, i) => ({
    index: i + 1,
    label: actual[i]?.label ?? labelFor(cfg.label, i + 1),
    rows: r.toLocaleString(),
    bytes: `${Math.max(Math.round((r * 64) / 1024), 1).toLocaleString()} KB`
  }))
})

/** 单批字节上限展示文案 */
const batchBytesLabel = `${Math.round(STREAM_LOAD_BATCH_BYTES / 1024 / 1024)} MB`

function statusMeta(s: StreamLoadStatus) {
  return STREAM_LOAD_STATUS_META[s] ?? { text: s, color: 'gray', hint: '' }
}

/** 复制到剪贴板:失败时提示手动选择(不静默吞错) */
async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    Message.success('已复制')
  } catch {
    Message.warning('当前浏览器不允许自动复制,请手动选中内容复制')
  }
}
</script>

<style lang="scss" scoped>
.sl-panel {
  &__lead {
    margin-bottom: 8px;
  }

  :deep(.arco-collapse-item-header) {
    font-size: 13px;
    font-weight: 600;
  }
}

.sl-endpoint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}

.sl-url {
  font-family: 'Menlo', monospace;
  font-size: 12px;
  background: var(--color-fill-2);
  padding: 2px 8px;
  border-radius: 4px;
  word-break: break-all;
}

.sl-key {
  font-family: 'Menlo', monospace;
  font-size: 12px;
  color: #165dff;
}

.sl-val {
  font-family: 'Menlo', monospace;
  font-size: 12px;
  color: var(--color-text-2);
  word-break: break-all;
}

.sl-hint {
  font-size: 12px;
  color: var(--color-text-3);
  margin-top: 6px;
}

.sl-code {
  margin: 8px 0 0;
  padding: 10px 12px;
  background: var(--color-fill-1);
  border-radius: 4px;
  font-family: 'Menlo', monospace;
  font-size: 12px;
  line-height: 1.6;
  color: var(--color-text-1);
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
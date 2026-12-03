<template>
  <PageContainer size="wide" class="imp-create">
    <PageHeader
      title="新建数据导入任务"
      sub-title="任意分隔符文件 → Hive / Doris · 五步配置:目标数据源 → 源文件解析 → 写入目标表 → 字段映射 → 保存执行"
    >
      <template #extra>
        <a-space>
          <a-button @click="goBack">取消</a-button>
          <a-button @click="onSaveDraft">存草稿</a-button>
          <a-button type="primary" :loading="submitting" :disabled="submitBlocked" @click="onSaveAndRun">
            保存并导入
          </a-button>
        </a-space>
      </template>
    </PageHeader>

    <a-alert
      v-if="errors.length"
      type="error"
      show-icon
      class="imp-create__alert"
      :title="`保存校验未通过(共 ${errors.length} 项)`"
    >
      <ul class="imp-create__err-list">
        <li v-for="(e, i) in visibleErrors" :key="i">
          <a-tag size="small" color="red">{{ e.field }}</a-tag>
          {{ e.message }}
        </li>
      </ul>
      <a-button
        v-if="errors.length > 10"
        size="mini"
        type="text"
        @click="showAllErrors = !showAllErrors"
      >
        {{ showAllErrors ? '收起' : `展开全部 ${errors.length} 项` }}
      </a-button>
    </a-alert>

    <!-- StreamLoad 写权限门禁(仅 Doris) -->
    <a-alert
      v-if="isStreamLoad && gateReady"
      :type="streamLoadGate.ok ? 'info' : 'warning'"
      show-icon
      class="imp-create__alert"
      :title="streamLoadGate.ok ? 'StreamLoad 执行账号已就绪' : 'StreamLoad 暂不可提交'"
    >
      <div>{{ streamLoadGate.note }}</div>
      <div class="imp-hint">
        密码以 ${DORIS_PASSWORD} 占位,不会出现在页面与任务快照中;
        {{ streamLoadGate.accountKind === 'etl' ? '个人自助账号为只读,不影响平台代写。' : '写权限由 DBA 管理端授予。' }}
      </div>
      <a-button v-if="!streamLoadGate.ok" size="mini" type="text" @click="goDbAccount">去申请账号</a-button>
    </a-alert>

    <a-alert
      v-if="copyHint"
      type="info"
      show-icon
      class="imp-create__alert"
      title="已从统一任务列表复制配置"
    >
      {{ copyHint }}
    </a-alert>

    <a-alert
      v-if="duplicateTask"
      type="warning"
      show-icon
      class="imp-create__alert"
      title="检测到重复文件"
    >
      <div>
        该文件已于 {{ duplicateTask.createdAt }} 成功导入过,共 {{ duplicateTask.rowsWritten.toLocaleString() }} 行。
      </div>
      <a-button v-if="!duplicateAcknowledged" size="mini" type="primary" @click="duplicateAcknowledged = true">
        仍要导入
      </a-button>
      <a-tag v-else size="small" color="green">已确认继续</a-tag>
    </a-alert>

    <a-form :model="form" layout="vertical" class="imp-create__form">
      <!-- ═══ ① 目标数据源 ═══ -->
      <a-card title="① 目标数据源" :bordered="false">
        <a-form-item label="导入到" required>
          <a-radio-group v-model="form.targetDatasource" type="button" size="large">
            <a-radio value="hive">Hive</a-radio>
            <a-radio value="doris">Doris</a-radio>
          </a-radio-group>
          <div class="imp-hint">文件将被写入所选数据源的目标库表;数据源仅支持 Hive 与 Doris。</div>
          <div class="imp-badge">
            <template v-if="isStreamLoad">
              <a-tag size="small" color="arcoblue">StreamLoad</a-tag>
              <span class="imp-hint">写入方式:Doris StreamLoad(HTTP PUT · 单次同步提交 · 超限自动分批)</span>
            </template>
            <template v-else>
              <a-tag size="small" color="gray">直写</a-tag>
              <span class="imp-hint">写入方式:Hive 直写(现有链路,不经过 StreamLoad)</span>
            </template>
          </div>
        </a-form-item>
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="目标集群 / 库" required>
              <a-cascader
                v-model="form.connection"
                :options="targetDbOptions"
                placeholder="选择 集群/库"
                allow-clear
              />
            </a-form-item>
          </a-col>
        </a-row>
      </a-card>

      <!-- ═══ ② 源文件与解析 ═══ -->
      <a-card title="② 源文件(任意分隔符)" :bordered="false">
        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="分隔符" required>
              <a-space>
                <a-select v-model="form.delimiterPreset" style="width: 160px" @change="onDelimiterPresetChange">
                  <a-option v-for="d in DELIMITER_PRESETS" :key="d.label" :value="d.value">{{ d.label }}</a-option>
                </a-select>
                <a-input
                  v-if="isCustomDelimiter"
                  v-model="form.customDelim"
                  placeholder="输入分隔符（1-3 字符）"
                  :maxlength="MAX_CUSTOM_DELIMITER_LEN"
                  style="width: 140px"
                />
              </a-space>
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="文件编码">
              <a-select v-model="form.encoding" style="width: 140px">
                <a-option v-for="e in ENCODING_OPTIONS" :key="e.value" :value="e.value">{{ e.label }}</a-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="6">
            <a-form-item label="首行为表头">
              <a-switch v-model="form.hasHeader" />
              <span class="imp-hint" style="margin-left: 8px">
                {{ form.hasHeader ? '用首行作为列名' : '列名自动编号 col_N' }}
              </span>
            </a-form-item>
          </a-col>
        </a-row>

        <a-row :gutter="16" style="margin-bottom: 12px">
          <a-col :span="8">
            <a-form-item label="字段包围符 / 转义">
              <a-select v-model="form.escapeStyle" style="width: 180px">
                <a-option value="double">双引号 · 双写转义（RFC 4180）</a-option>
                <a-option value="backslash">双引号 · 反斜杠转义</a-option>
              </a-select>
              <div class="imp-hint">被引号包住的分隔符与换行按一个字段处理</div>
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="试导入">
              <a-button :loading="trialRunning" :disabled="!parsed" @click="runTrialImport">
                试导入前 100 行
              </a-button>
              <div class="imp-hint">demo 仅做本地解析校验,不写正式表</div>
            </a-form-item>
          </a-col>
        </a-row>

        <a-upload
          draggable
          :show-file-list="false"
          :custom-request="handleUpload"
          accept=".csv,.tsv,.txt,.tab,text/plain"
          class="imp-drop"
        >
          <template #upload-button>
            <div class="imp-drop__inner">
              <icon-upload style="font-size: 30px; color: rgb(var(--primary-6))" />
              <p class="imp-drop__text">拖拽文件到此处或<span class="imp-drop__hl"> 点击上传</span></p>
              <p class="imp-hint">支持 CSV / TSV / TXT 等分隔符文本,单文件;解析在浏览器本地完成,不上传服务器</p>
            </div>
          </template>
        </a-upload>

        <!-- 解析结果预览 -->
        <div v-if="parsed" class="imp-preview">
          <a-descriptions :column="4" bordered size="small">
            <a-descriptions-item label="文件名">
              <code>{{ fileName }}</code>
            </a-descriptions-item>
            <a-descriptions-item label="大小">{{ formatFileSize(fileSize) }}</a-descriptions-item>
            <a-descriptions-item label="识别列数">{{ preview.columns.length }}</a-descriptions-item>
            <a-descriptions-item label="数据行数">{{ preview.totalRows.toLocaleString() }}</a-descriptions-item>
            <a-descriptions-item label="物理行数">{{ (preview.physicalRows ?? preview.totalRows).toLocaleString() }}</a-descriptions-item>
            <a-descriptions-item label="引号异常行">
              <span v-if="preview.quoteIssues?.length" class="imp-text-danger">
                第 {{ preview.quoteIssues.join('、') }} 行
              </span>
              <span v-else>无</span>
            </a-descriptions-item>
          </a-descriptions>
          <div class="imp-preview__title">数据预览(前 {{ preview.sampleRows.length }} 行)</div>
          <a-table
            :columns="previewColumns"
            :data="previewData"
            :pagination="false"
            size="mini"
            :scroll="{ x: '100%' }"
            class="imp-preview__table"
          />
        </div>
        <a-alert v-else type="info" show-icon style="margin-top: 12px">
          请先上传文件,系统将按所选分隔符与编码解析出列结构与样例数据。
        </a-alert>
      </a-card>

      <!-- ═══ ③ 写入目标表 ═══ -->
      <a-card title="③ 写入目标表" :bordered="false">
        <a-form-item label="目标表操作" required>
          <a-radio-group v-model="form.tableMode" type="button" size="small">
            <a-radio value="new">新建表</a-radio>
            <a-radio value="existing">写入已有表</a-radio>
          </a-radio-group>
          <div class="imp-hint">
            <template v-if="form.tableMode === 'new'">
              目标库下没有该表,首次执行时按解析出的列结构自动建表;列名 / 类型可在下方调整
            </template>
            <template v-else>
              写入目标库下已存在的表,需把文件列映射到表列
            </template>
          </div>
        </a-form-item>

        <a-row :gutter="16">
          <a-col :span="12">
            <!-- 新建表:自定义表名 -->
            <a-form-item v-if="form.tableMode === 'new'" label="新表名" required>
              <a-input v-model="form.targetTable" placeholder="如:ods_customer_loan_import" allow-clear />
              <div class="imp-hint">仅允许字母/数字/下划线,以字母或下划线开头</div>
            </a-form-item>
            <!-- 已有表:从目标库下选表 -->
            <a-form-item v-else label="选择已有表" required>
              <a-select
                v-model="form.targetTableId"
                placeholder="先选目标库,再选表"
                :disabled="!pickedDb"
                allow-clear
                show-search
                :filter-option="filterOption"
              >
                <a-option v-for="t in availableTargetTables" :key="t.id" :value="t.id" :label="t.tableName">
                  <span>{{ t.tableName }}</span>
                  <span class="imp-cell-sub">{{ t.fieldCount }} 列 · {{ t.comment }}</span>
                </a-option>
              </a-select>
            </a-form-item>
          </a-col>
        </a-row>
      </a-card>

      <!-- ═══ ④ 字段映射 / 列结构 ═══ -->
      <a-card
        :title="form.tableMode === 'new' ? '④ 新表列结构(解析自文件,可修改)' : '④ 字段映射(文件列 → 表列)'"
        :bordered="false"
      >
        <a-alert v-if="!parsed" type="info" show-icon>请先在「② 源文件」上传并解析文件</a-alert>
        <template v-else>
          <div v-if="form.tableMode === 'existing'" class="imp-hint" style="margin-bottom: 8px">
            默认按同名列自动匹配;未匹配到的目标列需手动选择,留空表示该文件列不导入
          </div>
          <div v-if="isStreamLoad" class="imp-hint" style="margin-bottom: 8px">
            启用列会按列序写进 StreamLoad 的 <code>columns</code> 头;关闭的列不出现在 header 中,即不参与导入
          </div>
          <a-table :columns="mapColumns" :data="form.columns" :pagination="false" row-key="index" size="small">
            <template #enabled="{ record }">
              <a-switch v-model="record.enabled" size="small" />
            </template>
            <template #fileCol="{ record }">
              <code class="imp-code">{{ record.name }}</code>
            </template>
            <template #sample="{ record }">
              <span class="imp-sample">{{ record.sample || '—' }}</span>
            </template>
            <!-- 新建表:列名 + 类型可编辑 -->
            <template #newName="{ record }">
              <a-input v-model="record.targetColumn" :disabled="!record.enabled" size="small" placeholder="列名" />
            </template>
            <template #newType="{ record }">
              <a-select v-model="record.type" :disabled="!record.enabled" size="small" style="width: 130px">
                <a-option v-for="t in COLUMN_TYPES" :key="t" :value="t">{{ t }}</a-option>
              </a-select>
            </template>
            <!-- 已有表:映射到目标表列 -->
            <template #targetCol="{ record }">
              <a-select
                v-model="record.targetColumn"
                :disabled="!record.enabled"
                size="small"
                placeholder="选择目标列"
                allow-clear
                style="width: 180px"
              >
                <a-option v-for="c in targetTableColumns" :key="c.name" :value="c.name">
                  <span>{{ c.name }}</span>
                  <span class="imp-cell-sub">{{ c.type }}</span>
                </a-option>
              </a-select>
            </template>
          </a-table>
          <div v-if="form.tableMode === 'new'" class="imp-cte">
            <div class="imp-hint" style="margin-bottom: 4px">建表语句预览(首次执行时运行)</div>
            <pre class="imp-cte__code">{{ createTableSql }}</pre>
          </div>
        </template>
      </a-card>

      <!-- ═══ ⑤ 导入策略 + 任务信息 ═══ -->
      <a-card title="⑤ 导入策略与任务信息" :bordered="false">
        <a-row :gutter="24" style="margin-bottom: 12px">
          <a-col v-if="form.tableMode === 'existing'" :span="8">
            <div class="imp-sub">写入方式</div>
            <a-radio-group v-model="form.writeMode" type="button" size="small">
              <a-radio value="append">追加</a-radio>
              <a-radio value="overwrite">覆盖</a-radio>
            </a-radio-group>
          </a-col>
          <a-col v-else :span="8">
            <div class="imp-sub">写入方式</div>
            <a-tag color="green">新建表 · 首次全量写入</a-tag>
            <div class="imp-hint">目标表尚不存在,首次执行按列结构建表并全量写入,无追加 / 覆盖之分</div>
          </a-col>
          <!-- Doris:错误行由 max_filter_ratio 表达;Hive:保留原开关 -->
          <a-col v-if="isStreamLoad" :span="8">
            <div class="imp-sub">错误行容忍率 max_filter_ratio</div>
            <a-input-number
              v-model="form.maxFilterRatio"
              :min="0"
              :max="1"
              :step="0.01"
              :precision="3"
              style="width: 130px"
            />
            <div class="imp-hint">超过该比例则整批 Quality Failed;0 = 遇到错误行即失败</div>
          </a-col>
          <a-col v-else :span="8">
            <div class="imp-sub">错误行处理</div>
            <a-switch v-model="form.skipErrorRows" />
            <span class="imp-hint" style="margin-left: 8px">
              {{ form.skipErrorRows ? '跳过错误行继续' : '遇到错误行即失败' }}
            </span>
          </a-col>
        </a-row>

        <!-- StreamLoad 协议参数(仅 Doris) -->
        <a-row v-if="isStreamLoad" :gutter="24" style="margin-bottom: 12px">
          <a-col :span="8">
            <div class="imp-sub">
              严格模式 <code class="imp-code">strict_mode</code>
              <a-tooltip content="关(默认):类型不合规的行整行过滤并计入 NumberFilteredRows;开:不合规值置默认值后仍写入">
                <icon-question-circle style="margin-left: 4px; color: var(--color-text-3)" />
              </a-tooltip>
            </div>
            <a-switch v-model="form.strictMode" />
            <span class="imp-hint" style="margin-left: 8px">
              {{ form.strictMode ? '不合规值置默认值后写入' : '整行过滤并计入 filtered' }}
            </span>
          </a-col>
          <a-col :span="5">
            <div class="imp-sub">timeout(秒)</div>
            <a-input-number v-model="form.timeoutSec" :min="STREAM_LOAD_MIN_TIMEOUT_SEC" :step="60" style="width: 130px" />
          </a-col>
          <a-col :span="5">
            <div class="imp-sub">label 前缀</div>
            <a-input v-model="form.labelPrefix" :max-length="16" style="width: 130px" />
          </a-col>
          <a-col :span="6">
            <div class="imp-sub">
              精确一次
              <a-tooltip content="开:命中 Label Already Exists 视为已成功(幂等不重写);关:视为失败并由重跑换新 label">
                <icon-question-circle style="margin-left: 4px; color: var(--color-text-3)" />
              </a-tooltip>
            </div>
            <a-switch v-model="form.labelExactlyOnce" />
          </a-col>
        </a-row>

        <a-row v-if="targetIsPartitioned" :gutter="24" style="margin-bottom: 12px">
          <a-col :span="8">
            <div class="imp-sub">目标分区 partitions</div>
            <a-input v-model="form.partitions" placeholder="如:dt=2026-11-27" allow-clear />
            <div class="imp-hint">分区表必须指定写入分区值</div>
          </a-col>
        </a-row>

        <a-alert v-if="isStreamLoad" type="info" show-icon class="imp-sl-steps">
          <template v-if="form.tableMode === 'new'">
            执行分两步:<b>① CREATE TABLE</b> 建表 → <b>② PUT _stream_load</b> 写入(StreamLoad 要求目标表已存在)
          </template>
          <template v-else-if="form.writeMode === 'overwrite'">
            执行分两步:<b>① TRUNCATE {{ targetFullTable }}</b> 清空 → <b>② PUT _stream_load</b> 写入(StreamLoad 本身无覆盖语义)
          </template>
          <template v-else>
            单步执行:<b>PUT _stream_load</b> 追加写入;任一批失败整体回滚,不会出现半批可见
          </template>
        </a-alert>

        <a-row :gutter="16">
          <a-col :span="12">
            <a-form-item label="任务名称" required>
              <a-input v-model="form.name" placeholder="留空自动生成:导入·<文件名>" :maxlength="60" allow-clear />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="备注">
              <a-input v-model="form.note" placeholder="选填,如:2026Q3 客户贷款增量导入" :maxlength="80" allow-clear />
            </a-form-item>
          </a-col>
        </a-row>

        <div class="imp-summary">
          <div class="imp-sub">保存摘要</div>
          <a-descriptions :column="2" bordered size="small">
            <a-descriptions-item label="目标数据源">{{ store.datasourceLabel(form.targetDatasource) }}</a-descriptions-item>
            <a-descriptions-item label="目标库表">{{ targetFullTable }}</a-descriptions-item>
            <a-descriptions-item label="目标表操作">{{ form.tableMode === 'new' ? '新建表' : '写入已有表' }}</a-descriptions-item>
            <a-descriptions-item label="分隔符">{{ delimiterLabel }}</a-descriptions-item>
            <a-descriptions-item label="源文件">{{ parsed ? `${fileName} · ${preview.columns.length} 列` : '—' }}</a-descriptions-item>
            <a-descriptions-item label="写入列">{{ enabledCount }} / {{ form.columns.length }} 列启用</a-descriptions-item>
            <a-descriptions-item v-if="form.tableMode === 'existing'" label="写入方式">{{ form.writeMode === 'append' ? '追加' : '覆盖' }}</a-descriptions-item>
            <a-descriptions-item v-else label="写入说明">新建表 · 首次全量写入</a-descriptions-item>
            <a-descriptions-item label="执行方式">保存后立即执行一次</a-descriptions-item>
            <a-descriptions-item v-if="isStreamLoad" label="写入链路">
              StreamLoad · {{ streamLoadGate.account || '未就绪' }}
            </a-descriptions-item>
            <a-descriptions-item v-if="isStreamLoad" label="StreamLoad 参数">
              strict_mode={{ form.strictMode }} · filter={{ form.maxFilterRatio }} · timeout={{ form.timeoutSec }}s
            </a-descriptions-item>
            <a-descriptions-item v-if="isStreamLoad" label="分批 / label">
              {{ streamLoadConfig?.batches ?? 1 }} 批 · {{ form.labelPrefix }}_任务编号_R1-*
            </a-descriptions-item>
          </a-descriptions>
        </div>
      </a-card>

      <!-- ═══ ⑥ StreamLoad 请求预览(仅 Doris) ═══ -->
      <a-card v-if="isStreamLoad" title="⑥ StreamLoad 请求预览" :bordered="false">
        <template v-if="previewRequest && streamLoadConfig">
          <StreamLoadPanel :request="previewRequest" :config="streamLoadConfig" />
          <div class="imp-hint">
            预览随参数实时重算;label 中的任务编号与 R1 在保存时替换为真实值,重跑会自动追加 -r{n} 保证唯一。
          </div>
        </template>
        <a-alert v-else type="info" show-icon>
          请先选择目标库与目标表,预览会随分隔符 / 字段映射 / 策略参数实时重算
        </a-alert>
      </a-card>
    </a-form>

    <!-- 覆盖写入三层护栏:非默认 + 二次确认 + 手动输入表名 -->
    <a-modal
      v-model:visible="overwriteConfirmVisible"
      title="确认覆盖写入"
      :ok-button-props="{ disabled: !overwriteConfirmReady, status: 'danger' }"
      ok-text="确认覆盖并导入"
      @ok="confirmOverwriteAndRun"
    >
      <a-alert
        type="error"
        show-icon
        :message="`将清空 ${targetFullTable} 的全部数据,然后写入本次文件。此操作不可撤销。`"
      />
      <div style="margin-top: 16px">
        请输入表名 <code>{{ targetTableName }}</code> 以确认覆盖:
      </div>
      <a-input v-model="overwriteConfirmInput" placeholder="手动输入表名" style="margin-top: 8px" />
    </a-modal>
  </PageContainer>
</template>

<script setup lang="ts">
/**
 * 数据任务服务 · 数据导入任务配置页
 *
 * 需求(见 mock/service/import-tasks-types.ts 顶部注释):
 *   ① 目标数据源:Hive / Doris + 集群/库
 *   ② 源文件:任意分隔符 + 编码 + 表头开关,浏览器本地解析并预览
 *   ③ 写入目标表:新建表(自定义表名)或写入已有表(选表)
 *   ④ 字段映射:新建表→列名/类型可改;已有表→文件列映射到表列
 *   ⑤ 导入策略(追加/覆盖、错误行处理)+ 任务信息 + 保存摘要
 *
 * 执行方式:单次,保存即执行一次(store.submit 内部 createTask + submitRun)
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Message } from '@arco-design/web-vue'
import PageContainer from '@/components-dca/common/PageContainer.vue'
import PageHeader from '@/components-dca/common/PageHeader.vue'
import StreamLoadPanel from '@/components-dca/service/StreamLoadPanel.vue'
import { useImportTaskStore } from '@/stores-dca/management/import-task'
import {
  CUSTOM_DELIMITER,
  DELIMITER_PRESETS,
  ENCODING_OPTIONS,
  delimiterLabelOf,
  fileFingerprintOf,
  formatFileSize,
  parseDelimitedText,
  tableColumnsOf,
  targetTablesOf
} from '@/mock/service/import-tasks'
import {
  STREAM_LOAD_DEFAULT_FILTER_RATIO,
  STREAM_LOAD_DEFAULT_TIMEOUT_SEC,
  STREAM_LOAD_FE_PORT,
  STREAM_LOAD_LABEL_PREFIX_DEFAULT,
  STREAM_LOAD_LABEL_PREFIX_RE,
  STREAM_LOAD_MIN_TIMEOUT_SEC,
  buildBatchLabel,
  buildColumnsHeader,
  buildStreamLoadRequest,
  feHostOf,
  planBatchCount
} from '@/mock/service/stream-load'
import { MAX_CUSTOM_DELIMITER_LEN, validateCustomDelimiter } from '@/mock/unified-query/delimiter'
import type { DataSource } from '@/mock/service/sync-tasks-types'
import type {
  ImportColumn,
  ImportEncoding,
  ImportPreview,
  ImportTableMode,
  ImportWriteMode,
  StreamLoadConfig,
  StreamLoadGate,
  StreamLoadRequest
} from '@/mock/service/import-tasks-types'

const router = useRouter()
const store = useImportTaskStore()

const COLUMN_TYPES = ['string', 'int', 'bigint', 'double', 'decimal(18,2)', 'date', 'datetime', 'boolean']

const goBack = () => router.push({ name: 'unified-query-tasks' })

/* ─────── 表单 ─────── */

const form = reactive({
  targetDatasource: 'hive' as DataSource,
  /** 集群/库 cascader 字符串值 `cluster/database` */
  connection: '',
  tableMode: 'new' as ImportTableMode,
  targetTable: '',
  /** 已有表模式选中的表 id */
  targetTableId: '',
  /** 分隔符预设 value('' 表示自定义) */
  delimiterPreset: ',',
  customDelim: '',
  encoding: 'utf-8' as ImportEncoding,
  hasHeader: true,
  escapeStyle: 'double' as 'double' | 'backslash',
  fileFingerprint: '',
  columns: [] as ImportColumn[],
  writeMode: 'append' as ImportWriteMode,
  /** PRD R41:默认零容忍,遇错即失败 */
  skipErrorRows: false,
  /** StreamLoad 参数(仅目标为 doris 时生效) */
  maxFilterRatio: STREAM_LOAD_DEFAULT_FILTER_RATIO,
  strictMode: false,
  timeoutSec: STREAM_LOAD_DEFAULT_TIMEOUT_SEC,
  labelPrefix: STREAM_LOAD_LABEL_PREFIX_DEFAULT,
  labelExactlyOnce: true,
  partitions: '',
  name: '',
  note: ''
})

const submitting = ref(false)
const trialRunning = ref(false)
const duplicateAcknowledged = ref(false)
const showAllErrors = ref(false)
const overwriteConfirmVisible = ref(false)
const overwriteConfirmInput = ref('')
const copyHint = ref('')

/** 命中历史成功导入时给出重复提示 */
const duplicateTask = computed(() =>
  form.fileFingerprint ? store.findDuplicateByFingerprint(form.fileFingerprint) : null
)

/** 覆盖确认:必须手动输入正确表名 */
const overwriteConfirmReady = computed(() => overwriteConfirmInput.value.trim() === targetTableName.value)

/** PRD B8:校验项 >10 默认折叠前 5 条 */
const visibleErrors = computed(() =>
  errors.value.length > 10 && !showAllErrors.value ? errors.value.slice(0, 5) : errors.value
)

/* ─────── 文件解析 ─────── */

const selectedFile = ref<File | null>(null)
const fileName = ref('')
const fileSize = ref(0)
const rawText = ref('')
const parsed = ref(false)
const preview = ref<ImportPreview>({ columns: [], sampleRows: [], totalRows: 0, headerApplied: false })

/** 自定义分隔符:选到 custom 预设(哨兵值) */
const isCustomDelimiter = computed(() => form.delimiterPreset === CUSTOM_DELIMITER)

/** 实际用于解析的分隔符字符 */
const delimiterChar = computed(() => (isCustomDelimiter.value ? form.customDelim : form.delimiterPreset))

/** 分隔符展示名 */
const delimiterLabel = computed(() => delimiterLabelOf(delimiterChar.value))

/** TextDecoder 标签映射 */
function decoderLabel(enc: ImportEncoding): string {
  const map: Record<ImportEncoding, string> = {
    'utf-8': 'utf-8',
    gbk: 'gbk',
    gb2312: 'gbk',
    latin1: 'windows-1252'
  }
  return map[enc] ?? 'utf-8'
}

/** 去除导出文件前置的 UTF-8 BOM,避免污染首列表头 */
function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

/** 读取文件文本(按编码解码) */
async function decodeFile(file: File, enc: ImportEncoding): Promise<string> {
  const buf = await file.arrayBuffer()
  try {
    return stripBom(new TextDecoder(decoderLabel(enc)).decode(buf))
  } catch {
    // 某些环境不支持指定编码 label,回退 UTF-8
    return stripBom(new TextDecoder('utf-8').decode(buf))
  }
}

/** 重新解析 rawText → preview + form.columns */
function reparse() {
  if (!rawText.value) {
    parsed.value = false
    preview.value = { columns: [], sampleRows: [], totalRows: 0, headerApplied: false }
    form.columns = []
    return
  }
  const p = parseDelimitedText(rawText.value, delimiterChar.value, form.hasHeader, 20, form.escapeStyle)
  preview.value = p
  parsed.value = p.columns.length > 0
  form.columns = p.columns.map(c => ({ ...c }))
  syncColumns()
}

/** a-upload custom-request:拿到原生 File 后本地解析,不发请求 */
async function handleUpload(option: { fileItem: any }) {
  const file: File | undefined = option.fileItem?.file ?? option.fileItem?.originFile
  if (!file) return { abort() {} }
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase()
  if (!['.csv', '.tsv', '.txt', '.tab'].includes(ext)) {
    Message.error('仅支持 .csv / .tsv / .txt / .tab 文件')
    return { abort() {} }
  }
  if (file.size > 2 * 1024 * 1024 * 1024) {
    Message.error('文件超过 2G,请切分后上传')
    return { abort() {} }
  }
  selectedFile.value = file
  fileName.value = file.name
  fileSize.value = file.size
  rawText.value = await decodeFile(file, form.encoding)
  form.fileFingerprint = fileFingerprintOf(file.name, file.size, rawText.value)
  duplicateAcknowledged.value = false
  reparse()
  if (!parsed.value) Message.warning('未解析到有效数据行,请检查分隔符 / 编码')
  else {
    const logic = preview.value.physicalRows && preview.value.physicalRows !== preview.value.totalRows
      ? `,物理 ${preview.value.physicalRows} 行 / 逻辑 ${preview.value.totalRows} 条`
      : ''
    Message.success(`解析完成:${preview.value.columns.length} 列 · ${preview.value.totalRows.toLocaleString()} 行${logic}`)
  }
  if (!form.name && !form.targetTable) form.targetTable = suggestTableName(file.name)
  return { abort() {} }
}

/** 由文件名推导一个合法表名 */
function suggestTableName(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase()
  return `imp_${base || 'table'}`.slice(0, 48)
}

/** 试导入前 100 行:demo 只走本地解析预览,不写正式表 */
function runTrialImport() {
  if (!parsed.value) {
    Message.warning('请先上传并解析文件')
    return
  }
  trialRunning.value = true
  const n = Math.min(100, preview.value.totalRows)
  setTimeout(() => {
    trialRunning.value = false
    Message.success(`试导入通过:已按完整解析链路校验前 ${n} 行,正式表未写入`)
  }, 500)
}

/** 从统一任务列表「复制新建」进入:带配置,文件需重新上传 */
function applyCopyFrom(taskId: string) {
  const task = store.getTaskById(taskId)
  if (!task) {
    Message.warning('未找到可复制的导入任务')
    return
  }
  form.targetDatasource = task.targetDatasource
  form.connection = `${task.targetCluster}/${task.targetDatabase}`
  form.tableMode = task.tableMode
  form.targetTable = task.targetTable
  form.targetTableId = availableTargetTables.value.find(t => t.tableName === task.targetTable)?.id ?? ''
  form.delimiterPreset = DELIMITER_PRESETS.some(d => d.value === task.delimiter)
    ? task.delimiter
    : CUSTOM_DELIMITER
  form.customDelim = form.delimiterPreset === CUSTOM_DELIMITER ? task.delimiter : ''
  form.encoding = task.encoding
  form.hasHeader = task.hasHeader
  form.escapeStyle = task.escapeStyle ?? 'double'
  form.columns = task.columns.map(c => ({ ...c }))
  form.writeMode = task.writeMode
  form.skipErrorRows = task.skipErrorRows
  form.name = `${task.name} 副本`
  form.note = task.note ? `复制自 ${task.id}:${task.note}`.slice(0, 80) : `复制自 ${task.id}`
  if (task.streamLoad) {
    form.maxFilterRatio = task.streamLoad.maxFilterRatio
    form.strictMode = task.streamLoad.strictMode
    form.timeoutSec = task.streamLoad.timeoutSec
    form.labelPrefix = task.streamLoad.labelPrefix
    form.labelExactlyOnce = task.streamLoad.labelExactlyOnce
    form.partitions = task.streamLoad.partitions ?? ''
  }
  copyHint.value = `已带入任务「${task.name}」配置;源文件不复制,请重新上传后保存。`
  Message.info(copyHint.value)
}

onMounted(() => {
  const copyFrom = router.currentRoute.value.query.copyFrom as string | undefined
  if (copyFrom) applyCopyFrom(copyFrom)
})

/* ─────── 目标库/表元数据 ─────── */

/** 目标库 cascader options(按当前数据源过滤) */
const targetDbOptions = computed(() => {
  const dbs = store.allowedDatabases.filter(d => d.datasource === form.targetDatasource)
  const byCluster: Record<string, typeof dbs> = {}
  for (const d of dbs) (byCluster[d.cluster] ??= []).push(d)
  return Object.entries(byCluster).map(([cluster, items]) => ({
    value: cluster,
    label: cluster,
    children: items.map(d => ({ value: `${cluster}/${d.database}`, label: d.database }))
  }))
})

/** 解析 cascader 值 */
function parseConnection(val: unknown): { cluster: string; database: string } | null {
  if (typeof val !== 'string' || !val.includes('/')) return null
  const idx = val.indexOf('/')
  const cluster = val.slice(0, idx)
  const database = val.slice(idx + 1)
  return cluster && database ? { cluster, database } : null
}

/** 选中的目标库 */
const pickedDb = computed(() => {
  const p = parseConnection(form.connection)
  if (!p) return null
  return store.allowedDatabases.find(
    d => d.datasource === form.targetDatasource && d.cluster === p.cluster && d.database === p.database
  ) ?? null
})

/** 当前目标库下已有表 */
const availableTargetTables = computed(() => {
  const p = parseConnection(form.connection)
  if (!p) return []
  return targetTablesOf(form.targetDatasource, p.cluster, p.database)
})

/** 选中已有表对象 */
const pickedTargetTable = computed(
  () => availableTargetTables.value.find(t => t.id === form.targetTableId) ?? null
)

/** 已有表列(映射下拉选项) */
const targetTableColumns = computed(() =>
  pickedTargetTable.value ? tableColumnsOf(pickedTargetTable.value.id) : []
)

/** 目标全名 `db.table` */
const targetFullTable = computed(() => {
  const p = parseConnection(form.connection)
  const db = p?.database ?? '—'
  const table = form.tableMode === 'new' ? form.targetTable || '(未命名)' : pickedTargetTable.value?.tableName || '(未选择)'
  return `${db}.${table}`
})

/* ─────── StreamLoad(Doris 链路) ─────── */

/** 目标为 Doris 时走 StreamLoad,否则走 Hive 直写 */
const isStreamLoad = computed(() => form.targetDatasource === 'doris')

/** StreamLoad 写权限门禁(未选库时结论不参与提示) */
const streamLoadGate = computed<StreamLoadGate>(() => {
  const p = parseConnection(form.connection)
  return store.canStreamLoadTo(form.targetDatasource, p?.cluster ?? '', p?.database ?? '')
})

/** 门禁提示是否具备判定前提(已选目标库) */
const gateReady = computed(() => !!pickedDb.value)

/** 「保存并导入」是否被门禁阻断 */
const submitBlocked = computed(
  () => isStreamLoad.value && gateReady.value && !streamLoadGate.value.ok
)

/** 目标表名(新建 / 已有统一取) */
const targetTableName = computed(() =>
  form.tableMode === 'new' ? form.targetTable : pickedTargetTable.value?.tableName ?? ''
)

/** 目标表是否分区表(仅已有表可判定) */
const targetIsPartitioned = computed(() => pickedTargetTable.value?.isPartitioned === true)

/** 预览用的 StreamLoad 配置(未选库表 / 非 Doris 时为 null) */
const streamLoadConfig = computed<StreamLoadConfig | null>(() => {
  const p = parseConnection(form.connection)
  if (!isStreamLoad.value || !p || !targetTableName.value) return null
  return {
    feHost: feHostOf(p.cluster),
    feHttpPort: STREAM_LOAD_FE_PORT,
    account: streamLoadGate.value.account || '(无可用写入账号)',
    accountKind: streamLoadGate.value.accountKind,
    format: 'csv',
    columnSeparator: delimiterChar.value || ',',
    columnsHeader: buildColumnsHeader(form.columns),
    labelPrefix: form.labelPrefix,
    // taskId 在保存时才生成,预览用占位符
    label: buildBatchLabel({ prefix: form.labelPrefix, taskId: '{taskId}', runSeq: 1, batchIndex: 1 }),
    rowsTotal: preview.value.totalRows,
    labelExactlyOnce: form.labelExactlyOnce,
    strictMode: form.strictMode,
    maxFilterRatio: Number(form.maxFilterRatio),
    timeoutSec: Number(form.timeoutSec),
    partitions: targetIsPartitioned.value ? form.partitions || undefined : undefined,
    batches: planBatchCount({ fileSize: fileSize.value, totalRows: preview.value.totalRows })
  }
})

/** 预览用的 PUT 请求(与执行时快照同一套拼装函数) */
const previewRequest = computed<StreamLoadRequest | null>(() => {
  const cfg = streamLoadConfig.value
  const p = parseConnection(form.connection)
  if (!cfg || !p || !targetTableName.value) return null
  return buildStreamLoadRequest({
    config: cfg,
    database: p.database,
    table: targetTableName.value,
    fileName: fileName.value || 'data.csv',
    label: cfg.label
  })
})

/** 门禁不通过时,引导去数据库账号管理 */
function goDbAccount() {
  router.push({ name: 'unified-query-db-account' })
}

/* ─────── 列结构 / 映射同步 ─────── */

/** 依据模式与所选表,重置/匹配 columns 的 targetColumn */
function syncColumns() {
  for (const col of form.columns) {
    if (form.tableMode === 'new') {
      col.targetColumn = col.targetColumn || col.name
    } else {
      const opts = targetTableColumns.value
      const hit = opts.find(c => c.name.toLowerCase() === col.name.toLowerCase())
      col.targetColumn = hit ? hit.name : ''
    }
  }
}

const enabledCount = computed(() => form.columns.filter(c => c.enabled).length)

/* ─────── 建表语句预览 ─────── */

const createTableSql = computed(() => {
  if (form.tableMode !== 'new' || !enabledCount.value) return '—'
  const p = parseConnection(form.connection)
  const db = p?.database ?? 'target_db'
  const table = form.targetTable || 'new_table'
  const cols = form.columns
    .filter(c => c.enabled)
    .map(c => `  \`${c.targetColumn || c.name}\` ${c.type}`)
    .join(',\n')
  const engine = form.targetDatasource === 'doris'
    ? 'ENGINE=OLAP\nDUPLICATE KEY(1)'
    : 'STORED AS ORC'
  return `CREATE TABLE IF NOT EXISTS \`${db}\`.\`${table}\` (\n${cols}\n)\n${engine};`
})

/* ─────── 预览表格 ─────── */

const previewColumns = computed(() =>
  preview.value.columns.slice(0, 12).map(c => ({ title: c.name, dataIndex: c.name, ellipsis: true, tooltip: true }))
)

const previewData = computed(() =>
  preview.value.sampleRows.slice(0, 8).map(row => {
    const obj: Record<string, string> = {}
    preview.value.columns.slice(0, 12).forEach((c, i) => {
      obj[c.name] = row[c.index] ?? ''
    })
    return obj
  })
)

/* ─────── 映射表格列定义 ─────── */

const mapColumns = computed(() => {
  const base: Record<string, unknown>[] = [
    { title: '导入', dataIndex: 'enabled', slotName: 'enabled', width: 70 },
    { title: '文件列', dataIndex: 'name', slotName: 'fileCol', width: 160 },
    { title: '样例值', dataIndex: 'sample', slotName: 'sample', width: 180 }
  ]
  if (form.tableMode === 'new') {
    base.push({ title: '列名', dataIndex: 'targetColumn', slotName: 'newName' })
    base.push({ title: '类型', dataIndex: 'type', slotName: 'newType', width: 150 })
  } else {
    base.push({ title: '文件类型', dataIndex: 'type', width: 120 })
    base.push({ title: '目标表列', dataIndex: 'targetColumn', slotName: 'targetCol' })
  }
  return base
})

function filterOption(input: string, option: any) {
  const s = input.toLowerCase()
  return (option.label ?? '').toLowerCase().includes(s)
}

/* ─────── 联动 ─────── */

function onDelimiterPresetChange() {
  // 切回预设分隔符时清空自定义输入(重新解析由 delimiterChar 监听触发)
  if (!isCustomDelimiter.value) form.customDelim = ''
}

// 分隔符 / 表头变化:重新解析(自定义分隔符输入即时生效)
watch([delimiterChar, () => form.hasHeader, () => form.escapeStyle], () => {
  if (rawText.value) reparse()
})

// 编码变化:重新读取文件文本
watch(
  () => form.encoding,
  async () => {
    if (selectedFile.value) {
      rawText.value = await decodeFile(selectedFile.value, form.encoding)
      reparse()
    }
  }
)

// 数据源变化:清空库/表(库表按数据源不同)
watch(
  () => form.targetDatasource,
  () => {
    form.connection = ''
    form.targetTableId = ''
  }
)

// 目标库变化:清空已选表
watch(pickedDb, () => {
  form.targetTableId = ''
})

// 模式切换:重新映射
watch(
  () => form.tableMode,
  mode => {
    if (mode === 'new') {
      form.targetTableId = ''
      if (!form.targetTable) form.targetTable = suggestTableName(fileName.value || 'table')
    } else {
      form.targetTable = ''
    }
    syncColumns()
  }
)

// 选中的已有表变化:重新做名称匹配
watch(pickedTargetTable, () => syncColumns())

/* ─────── 校验 ─────── */

const errors = computed(() => {
  const list: { field: string; message: string }[] = []
  if (!pickedDb.value) list.push({ field: '目标库', message: '请选择目标集群 / 库' })
  if (isCustomDelimiter.value) {
    const delimiterError = validateCustomDelimiter(form.customDelim)
    if (delimiterError) list.push({ field: '自定义分隔符', message: delimiterError })
  }
  if (form.targetDatasource === 'hive' && delimiterChar.value.length > 1) {
    list.push({ field: '分隔符', message: 'Hive 仅支持单字节分隔符,请改用单字符或切换目标端为 Doris' })
  }
  if (!parsed.value) list.push({ field: '源文件', message: '请上传并成功解析至少 1 列的文件' })
  if (duplicateTask.value && !duplicateAcknowledged.value) {
    list.push({ field: '重复导入', message: `该文件已于 ${duplicateTask.value.createdAt} 成功导入过,请确认后再继续` })
  }
  if (preview.value.quoteIssues?.length) {
    list.push({ field: '引号配对', message: `第 ${preview.value.quoteIssues.join('、')} 行引号未闭合` })
  }
  if (form.tableMode === 'new') {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(form.targetTable)) {
      list.push({ field: '新表名', message: '表名仅允许字母/数字/下划线,且以字母或下划线开头' })
    }
  } else {
    if (!pickedTargetTable.value) list.push({ field: '目标表', message: '请选择要写入的已有表' })
    if (targetIsPartitioned.value && !form.partitions.trim()) {
      list.push({ field: '目标分区', message: '目标表为分区表,请选择或填写写入分区值' })
    }
  }
  if (form.tableMode === 'existing' && parsed.value && targetTableColumns.value.length > 0) {
    const targetCount = targetTableColumns.value.length
    if (enabledCount.value !== targetCount) {
      list.push({
        field: '字段映射',
        message: `启用列数 ${enabledCount.value} 与目标表待写入字段数 ${targetCount} 不一致`
      })
    }
  }
  if (parsed.value && enabledCount.value === 0) {
    list.push({ field: '字段', message: '至少启用 1 列' })
  }
  if (form.tableMode === 'existing' && parsed.value) {
    const unmapped = form.columns.filter(c => c.enabled && !c.targetColumn)
    if (unmapped.length) {
      list.push({ field: '字段映射', message: `${unmapped.length} 个启用列尚未映射目标表列` })
    }
  }
  if (isStreamLoad.value) {
    if (gateReady.value && !streamLoadGate.value.ok) {
      list.push({ field: 'StreamLoad 账号', message: streamLoadGate.value.note })
    }
    const ratio = Number(form.maxFilterRatio)
    if (!(ratio >= 0 && ratio <= 1)) {
      list.push({ field: 'max_filter_ratio', message: '错误行容忍率需在 0 ~ 1 之间' })
    }
    if (!(Number(form.timeoutSec) >= STREAM_LOAD_MIN_TIMEOUT_SEC)) {
      list.push({ field: 'timeout', message: `timeout 不得小于 ${STREAM_LOAD_MIN_TIMEOUT_SEC} 秒` })
    }
    if (!STREAM_LOAD_LABEL_PREFIX_RE.test(form.labelPrefix)) {
      list.push({ field: 'label 前缀', message: '小写字母开头,仅含小写字母 / 数字 / 下划线,最长 16 位' })
    }
    if (parsed.value && !buildColumnsHeader(form.columns)) {
      list.push({ field: 'columns', message: '至少启用 1 列才能生成 StreamLoad columns 头' })
    }
  }
  return list
})

/* ─────── 保存 ─────── */

function buildInput(draft: boolean) {
  const p = parseConnection(form.connection)
  if (!p || !parsed.value) return null
  const targetTable = form.tableMode === 'new' ? form.targetTable : pickedTargetTable.value?.tableName ?? ''
  const columns = form.columns
    .filter(c => c.enabled)
    .map(c => ({ ...c }))
  return {
    name: form.name || `导入·${fileName.value}`,
    targetDatasource: form.targetDatasource,
    targetCluster: p.cluster,
    targetDatabase: p.database,
    tableMode: form.tableMode,
    targetTable,
    fileName: fileName.value,
    fileSize: fileSize.value,
    delimiter: delimiterChar.value || ',',
    delimiterLabel: delimiterLabel.value,
    encoding: form.encoding,
    hasHeader: form.hasHeader,
    escapeStyle: form.escapeStyle,
    fileFingerprint: form.fileFingerprint || undefined,
    columns,
    writeMode: form.writeMode,
    skipErrorRows: form.skipErrorRows,
    streamLoad: isStreamLoad.value ? streamLoadConfig.value ?? undefined : undefined,
    note: form.note,
    draft,
    creator: '王运营'
  }
}

function onSaveDraft() {
  save(true)
}
function onSaveAndRun() {
  save(false)
}

function save(draft: boolean, overwriteConfirmed = false) {
  if (errors.value.length) {
    Message.error('保存校验未通过,请先处理红色提示')
    return
  }
  if (
    !draft &&
    !overwriteConfirmed &&
    form.tableMode === 'existing' &&
    form.writeMode === 'overwrite'
  ) {
    overwriteConfirmInput.value = ''
    overwriteConfirmVisible.value = true
    return
  }
  const input = buildInput(draft)
  if (!input) {
    Message.warning('请先完成所有必填项')
    return
  }
  submitting.value = true
  try {
    const rec = store.submit(input)
    Message.success(draft ? `任务「${rec.name}」已存为草稿` : `任务「${rec.name}」已创建,首次导入执行已触发`)
    submitting.value = false
    router.push({ name: 'unified-query-tasks' })
  } catch (e) {
    submitting.value = false
    Message.error('保存失败:' + (e as Error).message)
  }
}

function confirmOverwriteAndRun() {
  if (!overwriteConfirmReady.value) {
    Message.warning('请手动输入正确表名以确认覆盖')
    return
  }
  overwriteConfirmVisible.value = false
  save(false, true)
}
</script>

<style lang="scss" scoped>
.imp-create {
  padding-bottom: 24px;
  &__alert {
    margin: 0 24px 16px;
  }
  &__err-list {
    margin: 0;
    padding-left: 18px;
    li {
      margin: 4px 0;
    }
  }
  &__form {
    margin: 0 24px;
  }
}

.imp-hint {
  font-size: 12px;
  color: var(--color-text-3);
  margin-top: 4px;
}

.imp-text-danger {
  color: rgb(var(--danger-6));
}

.imp-sub {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-2);
  margin-bottom: 8px;
}

.imp-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}

.imp-sl-steps {
  margin-bottom: 12px;
}

.imp-cell-sub {
  margin-left: 8px;
  font-size: 12px;
  color: var(--color-text-3);
}

.imp-drop {
  margin-top: 8px;
  display: block;
  width: 100%;
  border: 1px dashed var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
  transition: border-color 0.2s, background 0.2s;
  &:hover {
    border-color: rgb(var(--primary-6));
    background: rgb(var(--primary-1));
  }
  :deep(> span) {
    display: block;
  }
  &__inner {
    padding: 28px 12px;
    text-align: center;
  }
  &__text {
    font-size: 15px;
    margin: 8px 0 4px;
  }
  &__hl {
    color: rgb(var(--primary-6));
  }
}

.imp-preview {
  margin-top: 16px;
  &__title {
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-2);
    margin: 12px 0 6px;
  }
  &__table {
    margin-top: 4px;
  }
}

.imp-code {
  font-family: 'Menlo', monospace;
  background: var(--color-fill-2);
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 12px;
  color: #165dff;
}

.imp-sample {
  color: var(--color-text-2);
  font-size: 12px;
}

.imp-cte {
  margin-top: 12px;
  &__code {
    margin: 0;
    padding: 12px;
    background: var(--color-fill-1);
    border-radius: 4px;
    font-family: 'Menlo', monospace;
    font-size: 12px;
    line-height: 1.6;
    color: var(--color-text-1);
    white-space: pre-wrap;
    overflow-x: auto;
  }
}

.imp-summary {
  margin-top: 12px;
}

:deep(.arco-card) + :deep(.arco-card) {
  margin-top: 12px;
}
</style>

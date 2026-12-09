<template>
  <div class="task-list-page">
    <a-page-header title="服务任务列表" subtitle="外数任务追踪：解决落库任务 / 外数离线回溯任务 / 外数在线回溯任务">
      <template #extra>
        <a-button @click="loadTasks">
          <template #icon><icon-refresh /></template>
          刷新
        </a-button>
      </template>
    </a-page-header>

    <!-- 状态统计条（R84 五种执行状态） -->
    <a-row :gutter="12" class="stat-row">
      <a-col v-for="s in statusStats" :key="s.status" :span="4">
        <div class="stat-card" :class="{ active: filters.status === s.status }" @click="toggleStatusFilter(s.status)">
          <div class="stat-value">{{ s.count }}</div>
          <div class="stat-label">{{ s.status }}</div>
        </div>
      </a-col>
    </a-row>

    <a-card class="list-card">
      <a-form :model="filters" layout="inline" class="filter-bar">
        <a-form-item label="任务类型">
          <a-select v-model="filters.taskType" placeholder="全部类型" allow-clear style="width: 160px">
            <a-option v-for="t in taskTypes" :key="t" :value="t">{{ t }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="执行状态">
          <a-select v-model="filters.status" placeholder="全部状态" allow-clear style="width: 140px">
            <a-option v-for="s in taskTypesStatus" :key="s" :value="s">{{ s }}</a-option>
          </a-select>
        </a-form-item>
        <a-form-item label="关键词">
          <a-input v-model="filters.keyword" placeholder="搜索文件名、机构、外数、backid 或任务ID" allow-clear style="width: 280px" />
        </a-form-item>
        <a-form-item>
          <a-space>
            <a-button type="primary" @click="loadTasks">
              <template #icon><icon-search /></template>
              查询
            </a-button>
            <a-button @click="resetFilters">重置</a-button>
          </a-space>
        </a-form-item>
      </a-form>

      <a-table :data="pagedTasks" :loading="loading" :pagination="pagination" row-key="taskId" @page-change="onPageChange">
        <template #columns>
          <a-table-column title="任务ID" data-index="taskId" :width="160">
            <template #cell="{ record }">
              <span class="mono">{{ record.taskId }}</span>
              <a-tag v-if="record.application" size="small" color="arcoblue" style="margin-left: 4px">申请</a-tag>
              <a-tag v-else-if="record.writeOperation" size="small" color="orange" style="margin-left: 4px">写操作</a-tag>
              <a-tag v-else size="small" color="gray" style="margin-left: 4px">只读</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="任务类型" data-index="displayTaskType" :width="160">
            <template #cell="{ record }">
              <a-tag size="small" :color="taskTypeColor(record.displayTaskType)">{{ record.displayTaskType }}</a-tag>
            </template>
          </a-table-column>
          <!-- backid 可点击，跳回落库流程页并定位到该批次所处环节 -->
          <a-table-column title="关联backid" data-index="backid" :width="150">
            <template #cell="{ record }">
              <a-link v-if="record.backid" class="mono" @click="gotoBatchStage(record)">{{ record.backid }}</a-link>
              <span v-else class="dim">—</span>
            </template>
          </a-table-column>
          <a-table-column title="合作机构" data-index="agencyName" :width="200" ellipsis tooltip />
          <a-table-column title="文件名" data-index="fileName" :width="230" ellipsis tooltip />
          <a-table-column title="创建时间" data-index="createTime" :width="170" />
          <a-table-column title="执行状态" data-index="status" :width="120">
            <template #cell="{ record }">
              <a-tag size="small" :color="statusColor(record.status)">{{ record.status }}</a-tag>
              <div v-if="record.status === '疑似卡死'" class="dim stuck-tip">
                超阈值 {{ record.stuckThresholdMinutes }} 分钟，系统不自动重跑
              </div>
            </template>
          </a-table-column>
          <a-table-column title="完成时间" data-index="finishTime" :width="170">
            <template #cell="{ record }">
              <span :class="{ dim: !record.finishTime }">{{ record.finishTime || '—' }}</span>
            </template>
          </a-table-column>
          <a-table-column title="操作人" data-index="operator" :width="170" ellipsis tooltip />
          <a-table-column title="操作" :width="150" fixed="right">
            <template #cell="{ record }">
              <a-space>
                <a-button type="text" size="small" @click="openTaskDetail(record)">任务详情</a-button>
                <!-- R91：疑似卡死需人工终止 -->
                <a-button v-if="record.status === '疑似卡死'" type="text" size="small" status="danger" @click="terminateTask(record)">
                  终止
                </a-button>
              </a-space>
            </template>
          </a-table-column>
        </template>
      </a-table>
    </a-card>

    <!-- 任务详情抽屉：任务信息（含申请内容）/ 审批流（Demo）/ 落库记录（本任务 + 关联回溯任务） -->
    <a-drawer v-model:visible="detailVisible" :width="detailTask?.application?.approval?.email ? 1080 : 880" title="任务详情">
      <template v-if="detailTask">
        <a-tabs v-model:active-key="detailTab" type="card-gutter">
          <!-- 任务信息（含续做信息与失败原因） -->
          <a-tab-pane key="info" title="任务信息">
            <a-descriptions :column="2" bordered size="small" title="任务信息">
              <a-descriptions-item label="任务ID">
                <span class="mono">{{ detailTask.taskId }}</span>
              </a-descriptions-item>
              <a-descriptions-item label="任务类型">
                {{ detailTask.displayTaskType }}
                <span v-if="detailTask.taskType !== detailTask.displayTaskType" class="dim">（{{ detailTask.taskType }}）</span>
              </a-descriptions-item>
              <a-descriptions-item label="执行状态">
                <a-tag :color="statusColor(detailTask.status)">{{ detailTask.status }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="任务性质">
                <a-tag :color="detailTask.writeOperation ? 'orange' : 'blue'" size="small">
                  {{ detailTask.writeOperation ? '写操作' : '只读' }}
                </a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="关联backid">
                <span class="mono">{{ detailTask.backid || '—' }}</span>
              </a-descriptions-item>
              <a-descriptions-item label="合作机构">{{ detailTask.agencyName }}</a-descriptions-item>
              <a-descriptions-item label="文件名" :span="2">{{ detailTask.fileName }}</a-descriptions-item>
              <a-descriptions-item label="创建时间">{{ detailTask.createTime }}</a-descriptions-item>
              <a-descriptions-item label="完成时间">{{ detailTask.finishTime || '—' }}</a-descriptions-item>
              <a-descriptions-item label="操作人">{{ detailTask.operator }}</a-descriptions-item>
              <a-descriptions-item label="卡死阈值">
                {{ detailTask.stuckThresholdMinutes ? `${detailTask.stuckThresholdMinutes} 分钟` : '—' }}
              </a-descriptions-item>
              <a-descriptions-item label="文件指纹" :span="2">
                <span class="mono">{{ detailTask.fileFingerprint || '—' }}</span>
              </a-descriptions-item>
              <a-descriptions-item v-if="detailTask.failReason" label="失败原因" :span="2">
                <span class="fail-reason">{{ detailTask.failReason }}</span>
              </a-descriptions-item>
            </a-descriptions>

            <a-descriptions v-if="detailTask.resumeContext" :column="2" bordered size="small" title="续做信息">
              <a-descriptions-item label="外数产品">{{ detailTask.resumeContext.product || '—' }}</a-descriptions-item>
              <a-descriptions-item label="接口号">{{ detailTask.resumeContext.interfaceId || '—' }}</a-descriptions-item>
              <a-descriptions-item label="Hive目标表">{{ detailTask.resumeContext.hiveTables?.join('、') || '—' }}</a-descriptions-item>
              <a-descriptions-item label="分区值">{{ detailTask.resumeContext.partitionValue || '—' }}</a-descriptions-item>
              <a-descriptions-item label="回溯日期">{{ detailTask.resumeContext.reviewDate || '—' }}</a-descriptions-item>
              <a-descriptions-item label="一致性校验目标表">{{ detailTask.resumeContext.consistencyTargetTable || '—' }}</a-descriptions-item>
              <a-descriptions-item label="续做落位">
                第 {{ detailTask.resumeContext.resumeStep + 1 }} 步
              </a-descriptions-item>
              <a-descriptions-item label="前置外发任务">
                {{ detailTask.resumeContext.outboundTaskIds.join('、') || '—' }}
              </a-descriptions-item>
            </a-descriptions>

            <template v-if="detailTask.application">
              <a-descriptions :column="2" bordered size="small" title="申请信息">
                <a-descriptions-item label="申请名称" :span="2">{{ detailTask.application.name }}</a-descriptions-item>
                <a-descriptions-item label="批次 backid">
                  <span class="mono">{{ detailTask.application.backid || '—' }}</span>
                </a-descriptions-item>
                <a-descriptions-item label="申请状态">
                  <a-tag size="small" color="arcoblue">{{ applicationStatusLabel(detailTask.application.status) }}</a-tag>
                </a-descriptions-item>
                <a-descriptions-item label="当前阶段">{{ applicationStageLabel(detailTask.application.currentStage) }}</a-descriptions-item>
                <a-descriptions-item label="合作机构">{{ detailTask.application.agency.name || '—' }}</a-descriptions-item>
                <a-descriptions-item label="征信编号">{{ detailTask.application.agency.licenseNo || '—' }}</a-descriptions-item>
                <a-descriptions-item label="样本数">{{ detailTask.application.sampleSummary.count }}</a-descriptions-item>
                <a-descriptions-item label="样本行数">{{ detailTask.application.sampleSummary.rows.toLocaleString() }}</a-descriptions-item>
                <a-descriptions-item label="关联外数" :span="2">
                  <a-space wrap :size="4">
                    <a-tag v-for="e in detailTask.application.externalData" :key="e.name" size="small" color="purple">
                      {{ e.name }}{{ e.interfaceId ? `（${e.interfaceId}）` : '' }}
                    </a-tag>
                    <span v-if="!detailTask.application.externalData.length" class="dim">—</span>
                  </a-space>
                </a-descriptions-item>
                <a-descriptions-item label="申请说明" :span="2">{{ detailTask.application.description || '—' }}</a-descriptions-item>
              </a-descriptions>

              <div class="application-section-title">样本与字段校验</div>
              <a-table
                :data="detailTask.application.samples"
                :pagination="false"
                row-key="name"
                size="small"
                class="application-sample-table"
              >
                <template #columns>
                  <a-table-column title="样本" data-index="name" ellipsis tooltip />
                  <a-table-column title="来源" :width="80">
                    <template #cell="{ record }">
                      {{ record.kind === 'library' ? '样本库' : 'CSV' }}
                    </template>
                  </a-table-column>
                  <a-table-column title="列 / 行" :width="110">
                    <template #cell="{ record }">{{ record.columns }} / {{ record.rows.toLocaleString() }}</template>
                  </a-table-column>
                  <a-table-column title="关联外数" :width="220" ellipsis tooltip>
                    <template #cell="{ record }">{{ record.externalData.join('、') || '—' }}</template>
                  </a-table-column>
                  <a-table-column title="字段绑定与校验">
                    <template #cell="{ record }">
                      <div v-for="c in record.checks" :key="c.field" class="application-check">
                        {{ c.field }} → {{ c.column }}（{{ c.hitCount }}/{{ c.total }}）
                      </div>
                      <span v-if="!record.checks.length" class="dim">—</span>
                    </template>
                  </a-table-column>
                </template>
              </a-table>
              <a-empty v-if="!detailTask.application.samples.length" description="该申请未登记样本明细" />
            </template>
          </a-tab-pane>

          <!-- 审批流：提交人 / 费用审核人 / 邮件外发，同页按步骤切换（纯前端演示） -->
          <a-tab-pane v-if="detailTask?.application?.approval?.email" key="flow" title="审批流">
            <div class="flow-toolbar">
              <span class="table-tip">纯前端演示：三步同页展示，可跳过切换查看</span>
              <a-button size="small" @click="skipApprovalStep">
                {{ approvalStep === 2 ? '回到步骤1' : '跳过此步' }}
              </a-button>
            </div>
            <a-steps
              :current="approvalStep + 1"
              size="small"
              changeable
              class="approval-steps"
              @change="onApprovalStepChange"
            >
              <a-step
                v-for="node in detailTask.application.approval.nodes"
                :key="node.title"
                :title="node.title"
                :description="`${node.role || node.assignee} · ${node.status}`"
              />
            </a-steps>

            <div v-show="approvalStep === 0" class="flow-panel">
              <div class="flow-panel-title">步骤 1 · 工单信息与费用确认（提交人可编辑）</div>
              <a-table :data="detailTask.application.samples" :pagination="false" row-key="name" size="small">
                <template #columns>
                  <a-table-column title="样本数据" data-index="name" ellipsis tooltip />
                  <a-table-column title="关联外数" data-index="externalData" ellipsis tooltip />
                  <a-table-column title="行数" :width="110">
                    <template #cell="{ record }">{{ record.rows.toLocaleString() }}</template>
                  </a-table-column>
                </template>
              </a-table>
              <div class="application-section-title">费用信息（按外数调整，提交人可编辑）</div>
              <div v-for="group in feeGroups" :key="group.externalData" class="fee-group">
                <div class="fee-group-title">
                  外部数据：{{ group.externalData }}
                  <span class="dim">数源 {{ group.source }} · 产品单价 {{ money(group.unitPrice) }} 元/条</span>
                </div>
                <a-table :data="group.rows" :pagination="false" row-key="sampleName" size="small">
                  <template #columns>
                    <a-table-column title="样本数据" data-index="sampleName" ellipsis tooltip />
                    <a-table-column title="有效样本量" :width="120">
                      <template #cell="{ record }">{{ record.validRows.toLocaleString() }}</template>
                    </a-table-column>
                    <a-table-column title="折扣" :width="110">
                      <template #cell="{ record }">
                        <a-input-number v-model="record.override.discount" size="mini" :min="0" :max="1" :step="0.05" style="width: 92px" />
                      </template>
                    </a-table-column>
                    <a-table-column title="最终单价" :width="110">
                      <template #cell="{ record }">{{ money(finalUnitPrice(record)) }} 元/条</template>
                    </a-table-column>
                    <a-table-column title="测试实际单价" :width="140">
                      <template #cell="{ record }">
                        <a-input-number
                          v-model="record.override.actualPrice"
                          size="mini"
                          :min="0"
                          :step="0.01"
                          placeholder="按最终单价"
                          style="width: 120px"
                        />
                      </template>
                    </a-table-column>
                    <a-table-column title="小计" :width="120">
                      <template #cell="{ record }">{{ money(finalUnitPrice(record) * record.validRows) }} 元</template>
                    </a-table-column>
                  </template>
                </a-table>
                <div class="fee-group-total">费用：{{ money(group.total) }} 元</div>
              </div>
              <div class="fee-total">合计费用：{{ money(totalFee) }} 元</div>
            </div>

            <div v-show="approvalStep === 1" class="flow-panel">
              <div class="flow-panel-title">步骤 2 · 团队审批（费用审核人，只读）</div>
              <a-descriptions :column="3" bordered size="small">
                <a-descriptions-item label="工单号">
                  <span class="mono">{{ detailTask.application.approval.workOrderNo }}</span>
                </a-descriptions-item>
                <a-descriptions-item label="合作机构">{{ detailTask.application.agency.name || '—' }}</a-descriptions-item>
                <a-descriptions-item label="合计费用">{{ money(totalFee) }} 元</a-descriptions-item>
              </a-descriptions>
              <div class="application-section-title">费用信息快参考（只读）</div>
              <a-table :data="approvalFeeRows" :pagination="false" row-key="key" size="small">
                <template #columns>
                  <a-table-column title="外部数据" data-index="externalData" ellipsis tooltip />
                  <a-table-column title="样本数据" data-index="sampleName" ellipsis tooltip />
                  <a-table-column title="有效样本量" :width="120">
                    <template #cell="{ record }">{{ record.validRows.toLocaleString() }}</template>
                  </a-table-column>
                  <a-table-column title="最终单价" :width="110">
                    <template #cell="{ record }">{{ money(finalUnitPrice(record)) }} 元/条</template>
                  </a-table-column>
                  <a-table-column title="小计" :width="120">
                    <template #cell="{ record }">{{ money(finalUnitPrice(record) * record.validRows) }} 元</template>
                  </a-table-column>
                </template>
              </a-table>
              <div class="application-section-title">审批意见</div>
              <a-textarea
                v-model="approvalDraft.comment"
                :rows="4"
                :max-length="200"
                show-word-limit
                placeholder="请填写审批意见"
              />
              <div class="flow-actions">
                <a-button @click="approvalStep = 0">返回</a-button>
                <a-space>
                  <a-button status="danger" @click="decideApproval('不同意')">不同意</a-button>
                  <a-button type="primary" @click="decideApproval('同意')">同意</a-button>
                </a-space>
              </div>
            </div>

            <div v-show="approvalStep === 2" class="flow-panel">
              <div class="flow-panel-title">步骤 3 · 邮件外发（邮件设置可编辑）</div>
              <a-result
                :status="approvalDraft.decision === '不同意' ? 'warning' : 'success'"
                :title="approvalDraft.decision === '不同意' ? '审批未通过，邮件不外发' : '审批通过，邮件待外发'"
                :subtitle="`工单 ${detailTask.application.approval.workOrderNo} · 审批意见：${approvalDraft.comment || '—'}`"
              />
              <div class="application-section-title">邮件设置（可编辑）</div>
              <a-form :model="approvalDraft" layout="vertical" size="small" class="flow-form">
                <a-form-item label="联系邮箱">
                  <a-select
                    v-model="approvalDraft.contacts"
                    multiple
                    allow-create
                    placeholder="按回车添加新邮箱"
                    style="width: 100%"
                  >
                    <a-option v-for="mail in approvalDraft.contacts" :key="mail" :value="mail">{{ mail }}</a-option>
                  </a-select>
                </a-form-item>
                <a-form-item label="邮件抄送（从配置文件读取，可编辑）">
                  <a-input v-model="approvalDraft.cc" placeholder="请输入抄送邮箱" />
                </a-form-item>
                <a-form-item label="整体路径（外发文件目录，可编辑）">
                  <a-input v-model="approvalDraft.path" placeholder="请输入外发文件整体路径" />
                </a-form-item>
                <a-form-item label="邮件标题（按模板生成，可编辑）">
                  <a-input v-model="approvalDraft.subject" placeholder="请输入邮件标题" />
                </a-form-item>
              </a-form>
              <div class="application-section-title">
                邮件正文（可编辑）
                <a-button size="mini" type="link" class="flow-template-btn" @click="regenerateEmailBody">
                  按模板生成正文
                </a-button>
              </div>
              <a-textarea v-model="approvalDraft.body" :rows="7" placeholder="请输入邮件正文" />
              <div class="flow-readonly-tip">邮件设置为纯前端演示，不做真实邮件发送。</div>
            </div>
          </a-tab-pane>

          <!-- 落库记录（按 backid 关联） -->
          <a-tab-pane key="record" title="落库记录">
            <div class="application-section-title">本任务的落库记录</div>
            <a-descriptions v-if="persistRecord" :column="2" bordered size="small">
              <a-descriptions-item label="backid 批次标识">
                <span class="mono">{{ persistRecord.backid }}</span>
              </a-descriptions-item>
              <a-descriptions-item label="落库状态">
                <a-tag size="small" color="arcoblue">{{ persistRecord.baseInfo.status }}</a-tag>
              </a-descriptions-item>
              <a-descriptions-item label="操作人">{{ persistRecord.baseInfo.operator }}</a-descriptions-item>
              <a-descriptions-item label="操作时间">{{ persistRecord.baseInfo.operateTime }}</a-descriptions-item>
              <a-descriptions-item label="合作机构">{{ persistRecord.agencyInfo.agencyName }}</a-descriptions-item>
              <a-descriptions-item label="社会统一征信编号">{{ persistRecord.agencyInfo.licenseNo }}</a-descriptions-item>
              <a-descriptions-item label="获取方式">{{ persistRecord.fileInfo.acquireMode }}</a-descriptions-item>
              <a-descriptions-item label="文件名" :span="2">{{ persistRecord.fileInfo.fileName }}</a-descriptions-item>
              <a-descriptions-item label="文件行数">{{ persistRecord.fileInfo.fileRows.toLocaleString() }}</a-descriptions-item>
              <a-descriptions-item label="文件大小">{{ formatSize(persistRecord.fileInfo.fileSize) }}</a-descriptions-item>
              <a-descriptions-item label="编码格式">{{ persistRecord.fileInfo.encoding }}</a-descriptions-item>
              <a-descriptions-item label="分隔符">{{ persistRecord.fileInfo.delimiter }}</a-descriptions-item>
              <a-descriptions-item label="外数产品">{{ persistRecord.mappingInfo.product }}</a-descriptions-item>
              <a-descriptions-item label="关联档案">{{ persistRecord.mappingInfo.productCode || '未建档（无可继承映射）' }}</a-descriptions-item>
              <a-descriptions-item label="接口号">{{ persistRecord.mappingInfo.interfaceId || '—' }}</a-descriptions-item>
              <a-descriptions-item label="映射版本">{{ persistRecord.mappingInfo.mappingVersion }}</a-descriptions-item>
              <a-descriptions-item label="标准 / 非标字段数">
                {{ persistRecord.mappingInfo.stdFieldCount }} / {{ persistRecord.mappingInfo.nonStdFieldCount }}
              </a-descriptions-item>
              <a-descriptions-item label="继承档案映射">{{ persistRecord.mappingInfo.inheritedFieldCount || 0 }} 行</a-descriptions-item>
              <a-descriptions-item label="Hive 目标表" :span="2">
                <!-- 目标表可多选：逐表只写与 TMP 字段匹配的列，旧记录未登记写入明细时仅展示表名 -->
                <a-space wrap :size="4">
                  <a-tag v-for="t in persistRecord.storageInfo.hiveTables" :key="t" size="small" color="arcoblue">{{ t }}</a-tag>
                </a-space>
                <div v-if="persistRecord.storageInfo.tableWrites?.length" style="margin-top: 4px">
                  <div v-for="w in persistRecord.storageInfo.tableWrites" :key="w.table" class="mono">
                    {{ w.table }}：写入 {{ w.matchedColumns.length }} 列{{ w.skippedColumns.length ? `，跳过 ${w.skippedColumns.length} 列（目标表无该列）` : '（字段全部匹配）' }}
                  </div>
                </div>
              </a-descriptions-item>
              <a-descriptions-item label="临时库表">{{ persistRecord.storageInfo.tempTable }}</a-descriptions-item>
              <a-descriptions-item label="入库行数">{{ persistRecord.storageInfo.loadedRows.toLocaleString() }}</a-descriptions-item>
              <a-descriptions-item label="分区字段">
                <span class="mono">{{ persistRecord.storageInfo.partitionField }}={{ persistRecord.storageInfo.partitionValue }}</span>
              </a-descriptions-item>
              <a-descriptions-item label="写入策略">{{ persistRecord.storageInfo.writeStrategy }}</a-descriptions-item>
              <a-descriptions-item label="临时库清理">{{ persistRecord.storageInfo.tempTableCleanup }}</a-descriptions-item>
              <a-descriptions-item label="上传文件清理">{{ persistRecord.storageInfo.uploadFileCleanup }}</a-descriptions-item>
              <a-descriptions-item label="计费主体">{{ persistRecord.billing.billingSubject }}</a-descriptions-item>
              <a-descriptions-item label="计费类型">{{ persistRecord.billing.billingType }}</a-descriptions-item>
              <a-descriptions-item label="计费条数">{{ persistRecord.billing.billingRows.toLocaleString() }}</a-descriptions-item>
              <a-descriptions-item label="预估费用">¥ {{ persistRecord.billing.estimatedAmount.toFixed(2) }}</a-descriptions-item>
            </a-descriptions>
            <a-empty v-else description="未找到该 backid 对应的落库记录" />

            <div class="application-section-title">关联回溯落库任务</div>
            <a-table :data="relatedBacktrackTasks" :pagination="false" row-key="taskId" size="small">
              <template #columns>
                <a-table-column title="任务ID" data-index="taskId" :width="150" ellipsis tooltip />
                <a-table-column title="任务类型" data-index="displayTaskType" :width="150" />
                <a-table-column title="执行状态" data-index="status" :width="100" />
                <a-table-column title="文件名" data-index="fileName" ellipsis tooltip />
                <a-table-column title="创建时间" data-index="createTime" :width="160" />
                <a-table-column title="操作" :width="90">
                  <template #cell="{ record }">
                    <a-button type="text" size="mini" @click="openTaskDetail(record)">查看</a-button>
                  </template>
                </a-table-column>
              </template>
            </a-table>
            <a-empty v-if="!relatedBacktrackTasks.length" description="暂无关联回溯落库任务" />
          </a-tab-pane>
        </a-tabs>
      </template>
      <a-empty v-else description="未找到该任务" />

      <template #footer>
        <a-space>
          <a-button @click="detailVisible = false">关闭</a-button>
          <a-button
            v-if="detailTask && (detailTask.status === '失败' || detailTask.status === '疑似卡死')"
            @click="restartTask(detailTask)"
          >
            重新发起
          </a-button>
          <a-button v-if="detailTask?.resumeContext" type="primary" @click="resumeTask(detailTask)">
            回到落库流程继续处理
          </a-button>
        </a-space>
      </template>
    </a-drawer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { Message, Modal } from '@arco-design/web-vue'
import { IconRefresh, IconSearch } from '@arco-design/web-vue/es/icon'
import { fetchAsyncTasks, fetchPersistRecord } from '../api/backtrack'
import { useExternalDataStore } from '@/modules/external-data/stores'
import type { AsyncTask, PersistRecord, TaskLogEntry } from '../mock/backtrackPersist'

const router = useRouter()
const store = useExternalDataStore()

/** 回溯申请同步到任务列表后的附加内容（与服务记录 applyData 同源） */
interface ApplicationSampleView {
  name: string
  kind: string
  columns: number
  rows: number
  externalData: string[]
  checks: Array<{ field: string; column: string; hitCount: number; total: number }>
}
interface ApprovalFee { sampleName: string; externalData: string; source: string; unitPrice: number }
interface ApprovalView {
  workOrderNo: string
  status: string
  nodes: Array<{ title: string; role?: string; assignee: string; status: string; time?: string; comment?: string }>
  samples: Array<{ name: string; externalData: string; agency: string; validRows: number; totalRows: number }>
  fees: ApprovalFee[]
  email?: { contacts: string[]; cc: string; path?: string; subject: string; body: string }
  storage: {
    samples: Array<{ name: string; kind: string; rows: number; columns: number; status: string }>
    externalData: Array<{ name: string; source: string; interfaceId?: string; unitPrice: number }>
    checks: Array<{ item: string; result: string; detail: string }>
    files: Array<{ name: string; rows: number; time: string; status: string }>
  }
}
interface ServiceApplicationView {
  serviceId: string
  backid: string
  name: string
  status: string
  currentStage: string
  description: string
  agency: { name?: string; code?: string; licenseNo?: string }
  sampleSummary: { count: number; rows: number }
  samples: ApplicationSampleView[]
  externalData: Array<{ name: string; interfaceId?: string; agency?: string; source?: string; unitPrice?: number }>
  approval?: ApprovalView
}
type DisplayTaskType = '解决落库任务' | '外数离线回溯任务' | '外数在线回溯任务'
type TaskRecord = Omit<AsyncTask, 'taskType'> & {
  taskType: AsyncTask['taskType'] | '回溯申请'
  displayTaskType: DisplayTaskType
  application?: ServiceApplicationView
}

/** 对外展示的三类业务任务 */
const taskTypes = ['解决落库任务', '外数离线回溯任务', '外数在线回溯任务'] as const

/** 执行状态枚举（R84） */
const taskTypesStatus = ['排队中', '执行中', '成功', '失败', '疑似卡死'] as const

const loading = ref(false)
const tasks = ref<TaskRecord[]>([])

/** 筛选条件 */
const filters = reactive({ taskType: '', status: '', keyword: '' })

/** 分页配置 */
const pagination = reactive({ current: 1, pageSize: 10, total: 0 })

/** 过滤后的任务列表 */
const filteredTasks = computed(() => {
  const kw = filters.keyword.trim()
  return tasks.value.filter((t) => {
    if (filters.taskType && t.displayTaskType !== filters.taskType) return false
    if (filters.status && t.status !== filters.status) return false
    if (kw) {
      const haystack = [
        t.fileName, t.backid, t.taskId, t.agencyName,
        ...(t.application?.externalData.map((e) => e.name) || []),
      ].join(' ').toLowerCase()
      if (!haystack.includes(kw.toLowerCase())) return false
    }
    return true
  })
})

/** 前端分页数据 */
const pagedTasks = computed(() => {
  const start = (pagination.current - 1) * pagination.pageSize
  return filteredTasks.value.slice(start, start + pagination.pageSize)
})

/** 状态统计（R84） */
const statusStats = computed(() =>
  taskTypesStatus.map((status) => ({
    status,
    count: tasks.value.filter((t) => t.status === status).length,
  }))
)

/** 状态标签色 */
const statusColor = (s: string) =>
  ({ 排队中: 'gray', 执行中: 'arcoblue', 成功: 'green', 失败: 'red', 疑似卡死: 'orange' }[s] || 'gray')

/** 任务类型标签色 */
const taskTypeColor = (t: string) =>
  ({ 解决落库任务: 'purple', 外数离线回溯任务: 'arcoblue', 外数在线回溯任务: 'cyan' }[t] || 'gray')

/** 服务状态 → 任务执行状态（沿用 R84 五种状态，申请审批中对应排队中） */
const serviceStatusToTaskStatus = (status: string): AsyncTask['status'] => {
  if (status === 'completed') return '成功'
  if (status === 'executing') return '执行中'
  if (status === 'failed') return '失败'
  return '排队中'
}

const applicationStatusLabel = (status?: string) =>
  ({ approving: '审批中', executing: '执行中', completed: '已完成', failed: '失败', draft: '草稿' }[status || ''] || status || '—')

const applicationStageLabel = (stage?: string) =>
  ({ preparation: '样本表准备', validation: '样本表校验', approval: '审批发起', execution: '调用发起', collection: '结果回收' }[stage || ''] || stage || '—')

const formatDateTime = (value?: string) => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/** 离线回溯任务按服务记录取 backid；旧记录无 backid 时按服务 ID 与申请日期确定性补算 */
const deriveBackid = (service: any, online: boolean): string => {
  if (online) return ''
  if (service.backid) return String(service.backid)
  const rawId = String(service.id ?? '')
  const sourceDate = new Date(service.createdAt || Date.now())
  const d = Number.isNaN(sourceDate.getTime()) ? new Date() : sourceDate
  let hash = 0
  for (let i = 0; i < rawId.length; i++) hash = (hash * 31 + rawId.charCodeAt(i)) >>> 0
  return `BACK${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(hash % 1000).padStart(3, '0')}`
}

/** 离线回溯审批工单：优先用 applyData.approval，缺失时按申请内容兜底生成 */
const buildApprovalView = (
  service: any, apply: any, samples: any[], externalData: any[],
  agency: any, backid: string, createdAt: string, online: boolean,
): ApprovalView | undefined => {
  if (online) return undefined
  const raw = apply.approval
  const defaultNodes: ApprovalView['nodes'] = [
    { title: '工单信息与费用确认', role: '提交人', assignee: service.creator || '当前用户', status: '完成', time: createdAt, comment: '' },
    { title: '团队审批（费用审核）', role: '费用审核人', assignee: '费用审核人', status: service.status === 'approving' ? '进行中' : '完成', time: '', comment: '' },
    { title: '邮件外发', role: '系统', assignee: '系统自动处理', status: service.status === 'completed' ? '完成' : '待审批', time: '', comment: '' },
  ]
  const defaultPath = backid ? `/data/external_backtrack/${backid}/` : '/data/external_backtrack/'
  const defaultEmail = {
    contacts: [] as string[],
    cc: 'pd-risk@pd.com',
    path: defaultPath,
    subject: `【外数离线回溯】${service.name} 样本外发确认`,
    body: [
      '您好，',
      `本次外数离线回溯外发文件已保存至整体路径：${defaultPath}`,
      '',
      ...samples.map((s) => `样本数据 ${s.name || '样本文件'}：外发有效样本量 ${Number(s.rows || 0).toLocaleString()} 条，关联外数 ${(s.externalData || externalData.map((e) => e.name)).join('、')}。`),
      '',
      '请按上述外数与有效样本量进行回溯处理。',
    ].join('\n'),
  }
  const approvalSamples: ApprovalView['samples'] = raw?.samples?.length ? raw.samples : samples.map((s) => ({
    name: s.name || '',
    externalData: (s.externalData || []).join('、') || externalData.map((e) => e.name).join('、'),
    agency: agency.name || '',
    validRows: Number(s.rows || 0),
    totalRows: Number(s.rows || 0),
  }))
  const fees: ApprovalFee[] = raw?.fees?.length ? raw.fees : samples.flatMap((s) => {
    const names: string[] = s.externalData?.length ? s.externalData : externalData.map((e) => e.name)
    return names.map((name) => {
      const ext = externalData.find((e) => e.name === name) || {}
      return {
        sampleName: s.name || '',
        externalData: name,
        source: ext.source || ext.agency || '',
        unitPrice: Number(ext.unitPrice ?? 0.01),
      }
    })
  })
  const storage: ApprovalView['storage'] = raw?.storage || {
    samples: samples.map((s) => ({
      name: s.name || '', kind: s.kind === 'library' ? '样本库表' : 'CSV',
      rows: Number(s.rows || 0), columns: Number(s.columns || 0),
      status: service.status === 'completed' ? '已落库' : '待外发',
    })),
    externalData: externalData.map((e) => ({
      name: e.name || '', source: e.source || e.agency || '',
      interfaceId: e.interfaceId, unitPrice: Number(e.unitPrice ?? 0.01),
    })),
    checks: samples.flatMap((s) => (s.checks || []).map((c: any) => ({
      item: `${c.field || c.label}命中率`,
      result: Number(c.total) && Number(c.hitCount ?? c.hit) / Number(c.total) >= 0.95 ? '通过' : '待检查',
      detail: `${c.hitCount ?? c.hit ?? 0} / ${c.total ?? 0}`,
    }))),
    files: backid ? [{
      name: `${backid}_外发回溯文件.zip`,
      rows: samples.reduce((n, s) => n + Number(s.rows || 0), 0),
      time: createdAt,
      status: service.status === 'completed' ? '已生成' : '待生成',
    }] : [],
  }
  return {
    workOrderNo: raw?.workOrderNo || `WO-${backid || String(service.id || '')}`,
    status: raw?.status || applicationStatusLabel(service.status),
    nodes: raw?.nodes?.length ? raw.nodes : defaultNodes,
    samples: approvalSamples,
    fees,
    email: raw?.email || defaultEmail,
    storage,
  }
}

/** 将服务记录（离线回溯 / 在线调用）映射为任务列表记录，内容直接取自 applyData */
const mapServiceApplication = (service: any, online: boolean): TaskRecord => {
  const apply = service.applyData || {}
  const samples: any[] = Array.isArray(apply.samples) ? apply.samples : []
  const summary = apply.sampleSummary || {
    count: samples.length,
    rows: samples.reduce((n: number, s: any) => n + Number(s?.rows || 0), 0),
  }
  const externalData: any[] = Array.isArray(apply.externalData) ? apply.externalData : []
  const agency = apply.agency || {}
  const createdAt = formatDateTime(service.createdAt)
  const finishedAt = formatDateTime(service.completedAt)
  const backid = deriveBackid(service, online)
  const logs: TaskLogEntry[] = [{
    time: createdAt,
    stage: '申请提交',
    message: `${service.name} 已提交，进入审批流程${backid ? `，生成批次 backid ${backid}` : ''}`,
  }]
  if (finishedAt) {
    logs.push({ time: finishedAt, stage: '申请完成', message: `${online ? '在线调用' : '回溯'}申请已完成` })
  }
  const application: ServiceApplicationView = {
    serviceId: String(service.id ?? ''),
    backid,
    name: service.name || '',
    status: service.status || 'approving',
    currentStage: service.currentStage || '',
    description: service.description || '',
    agency: { name: agency.name, code: agency.code, licenseNo: agency.licenseNo },
    sampleSummary: {
      count: Number(summary.count ?? samples.length),
      rows: Number(summary.rows ?? 0),
    },
    samples: samples.map((s) => ({
      name: s.name || '',
      kind: s.kind || 'library',
      columns: Number(s.columns || 0),
      rows: Number(s.rows || 0),
      externalData: Array.isArray(s.externalData) ? s.externalData : [],
      checks: (s.checks || []).map((c: any) => ({
        field: c.field || c.label || '',
        column: c.column || c.col || '',
        hitCount: Number(c.hitCount ?? c.hit ?? 0),
        total: Number(c.total ?? 0),
      })),
    })),
    externalData: externalData.map((e) => ({
      name: e.name || '',
      interfaceId: e.interfaceId,
      agency: e.agency,
      source: e.source || e.agency,
      unitPrice: Number(e.unitPrice ?? 0.01),
    })),
    approval: buildApprovalView(service, apply, samples, externalData, agency, backid, createdAt, online),
  }
  const rawId = String(service.id ?? '')
  return {
    taskId: `APP-${rawId.startsWith('SVC-') ? rawId.slice(4) : rawId.slice(-10)}`,
    taskType: '回溯申请',
    displayTaskType: online ? '外数在线回溯任务' : '外数离线回溯任务',
    backid,
    agencyName: agency.name || '',
    fileName: samples.map((s) => s.name).join('、') || service.name || '',
    createTime: createdAt,
    status: serviceStatusToTaskStatus(service.status),
    finishTime: finishedAt,
    operator: service.creator || '—',
    fileFingerprint: '',
    writeOperation: false,
    stuckThresholdMinutes: 0,
    logs,
    application,
  }
}

/** 加载任务列表：落库异步任务 + 离线回溯 / 在线调用服务记录 */
const loadTasks = async () => {
  loading.value = true
  try {
    await store.fetchServices()
    const services = store.services || []
    const applications = [
      ...services.filter((s: any) => s.serviceType === '外数离线回溯申请').map((s: any) => mapServiceApplication(s, false)),
      ...services.filter((s: any) => s.serviceType === '在线批量调用').map((s: any) => mapServiceApplication(s, true)),
    ].sort((a, b) => b.createTime.localeCompare(a.createTime))
    const asyncTasks = (await fetchAsyncTasks() as TaskRecord[]).map((t) => ({ ...t, displayTaskType: '解决落库任务' as const }))
    tasks.value = [...applications, ...asyncTasks]
    pagination.total = tasks.value.length
  } catch (e: any) {
    Message.error(e?.message ?? '获取任务列表失败')
  } finally {
    loading.value = false
  }
}

/** 点击状态卡片切换筛选 */
const toggleStatusFilter = (status: string) => {
  filters.status = filters.status === status ? '' : status
  pagination.current = 1
}

/** 重置筛选 */
const resetFilters = () => {
  filters.taskType = ''
  filters.status = ''
  filters.keyword = ''
  pagination.current = 1
}

/** 翻页 */
const onPageChange = (page: number) => {
  pagination.current = page
}

/* ---------- 任务详情抽屉（R88） ---------- */
const detailVisible = ref(false)
const detailTask = ref<TaskRecord | null>(null)
/** 当前页签：任务信息（含申请内容）/ 审批流 / 落库记录 */
const detailTab = ref('info')
/** 落库记录（按 backid 关联） */
const persistRecord = ref<PersistRecord | null>(null)
/** 同一 backid 下关联的回溯落库任务 */
const relatedBacktrackTasks = computed<TaskRecord[]>(() => {
  const backid = detailTask.value?.backid
  if (!backid) return []
  return tasks.value.filter((t) => t.backid === backid && t.taskId !== detailTask.value?.taskId)
})

/** 费用快参考：折扣与测试实际单价按任务 + 样本 + 外数独立保存 */
type FeeRowView = ApprovalFee & { key: string; validRows: number; override: { discount: number; actualPrice?: number } }
const feeOverrides = reactive<Record<string, { discount: number; actualPrice?: number }>>({})

const initFeeOverrides = (record: TaskRecord) => {
  for (const fee of record.application?.approval?.fees || []) {
    const key = `${record.taskId}|${fee.sampleName}|${fee.externalData}`
    if (!feeOverrides[key]) feeOverrides[key] = { discount: 1, actualPrice: undefined }
  }
}

const approvalFeeRows = computed<FeeRowView[]>(() => {
  const taskId = detailTask.value?.taskId || ''
  const samples = detailTask.value?.application?.approval?.samples || []
  return (detailTask.value?.application?.approval?.fees || []).map((fee) => {
    const key = `${taskId}|${fee.sampleName}|${fee.externalData}`
    const validRows = Number(samples.find((s) => s.name === fee.sampleName)?.validRows ?? 0)
    return { ...fee, key, validRows, override: feeOverrides[key] || { discount: 1, actualPrice: undefined } }
  })
})

const finalUnitPrice = (row: FeeRowView) => {
  const actual = Number(row.override.actualPrice)
  if (row.override.actualPrice !== undefined && row.override.actualPrice !== null && row.override.actualPrice !== '' && !Number.isNaN(actual)) {
    return actual
  }
  return Number(row.unitPrice) * Number(row.override.discount ?? 1)
}

/** 费用信息以外数为核心：一个外数一组，组内按样本列出用量与费用 */
const feeGroups = computed(() => {
  const groups = new Map<string, FeeRowView[]>()
  approvalFeeRows.value.forEach((row) => {
    const list = groups.get(row.externalData) || []
    list.push(row)
    groups.set(row.externalData, list)
  })
  return Array.from(groups, ([externalData, rows]) => ({
    externalData,
    source: rows[0]?.source || '',
    unitPrice: Number(rows[0]?.unitPrice ?? 0),
    rows,
    total: rows.reduce((sum, row) => sum + finalUnitPrice(row) * row.validRows, 0),
  }))
})

const totalFee = computed(() => feeGroups.value.reduce((sum, group) => sum + group.total, 0))
/** 审批流纯前端草稿：按任务隔离，步骤 1 提交人可编辑，步骤 2 审核人填写意见 */
interface ApprovalDraft {
  contacts: string[]
  cc: string
  path: string
  subject: string
  body: string
  comment: string
  decision?: '同意' | '不同意'
}
const approvalStep = ref(0)
const approvalDrafts = reactive<Record<string, ApprovalDraft>>({})
const approvalDraft = computed<ApprovalDraft>(() => {
  const taskId = detailTask.value?.taskId || ''
  return approvalDrafts[taskId] || { contacts: [], cc: '', path: '', subject: '', body: '', comment: '', decision: undefined }
})

const initApprovalDraft = (record: TaskRecord) => {
  approvalStep.value = 0
  const taskId = record.taskId
  const email = record.application?.approval?.email
  if (email && !approvalDrafts[taskId]) {
    approvalDrafts[taskId] = {
      contacts: [...email.contacts],
      cc: email.cc,
      path: email.path || '',
      subject: email.subject,
      body: email.body,
      comment: record.application?.approval?.nodes.find((n) => n.role === '费用审核人')?.comment || '',
      decision: undefined,
    }
  }
  if (!approvalDrafts[taskId]) {
    approvalDrafts[taskId] = { contacts: [], cc: '', path: '', subject: '', body: '', comment: '', decision: undefined }
  }
}

/** 根据当前样本、外数和整体路径重新生成正文，保证包含外数、有效样本量与路径 */
const regenerateEmailBody = () => {
  const draft = approvalDraft.value
  const approval = detailTask.value?.application?.approval
  draft.body = [
    '您好，',
    `本次外数离线回溯外发文件已保存至整体路径：${draft.path || '—'}`,
    '',
    ...(approval?.samples || []).map((s) => `样本数据 ${s.name}：外发有效样本量 ${Number(s.validRows || 0).toLocaleString()} 条，关联外数 ${s.externalData}。`),
    '',
    '请按上述外数与有效样本量进行回溯处理。',
  ].join('\n')
}

/** Arco Steps 抛出 1 基步骤号，页面内部使用 0 基 */
const onApprovalStepChange = (step: number) => {
  const target = step - 1
  if (target >= 0 && target < 3) approvalStep.value = target
}

/** Demo 用：跳过当前步骤，末步回到第一步 */
const skipApprovalStep = () => {
  approvalStep.value = approvalStep.value >= 2 ? 0 : approvalStep.value + 1
}

const decideApproval = (decision: '同意' | '不同意') => {
  const taskId = detailTask.value?.taskId
  if (!taskId || !approvalDrafts[taskId]) return
  approvalDrafts[taskId].decision = decision
  Message.success(`已${decision}，审批流仅作前端演示，不会提交服务端`)
  if (decision === '同意') approvalStep.value = 2
}

const money = (value?: number) => Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 3 })
const splitExternalNames = (value?: string) => (value || '').split(/[、,，]/).map((s) => s.trim()).filter(Boolean)

/**
 * 打开任务详情，同时按 backid 加载本任务的落库记录
 * @param record 任务记录
 */
const openTaskDetail = async (record: TaskRecord) => {
  detailTask.value = record
  initFeeOverrides(record)
  initApprovalDraft(record)
  detailTab.value = 'info'
  persistRecord.value = null
  detailVisible.value = true

  if (record.backid) {
    persistRecord.value = (await fetchPersistRecord(record.backid)) ?? null
  }
}

/**
 * 点击 backid：跳回外数回溯落库流程页并定位到该批次所处环节
 * backid 是落库批次标识（一个批次可关联多条任务），定位到批次卡点或最终产出
 * @param record 任务记录
 */
const gotoBatchStage = (record: TaskRecord) => {
  if (!record.backid) {
    Message.warning('该任务没有关联批次，无法定位批次详情')
    return
  }
  router.push({ name: 'RiskExternalDataBacktrackPersist', query: { backid: record.backid } })
}

/**
 * 继续下一步：回到外数回溯落库流程并回填上下文
 * R92 任务列表不承载落库主流程操作，实际动作仍在落库流程中发起
 * @param record 任务记录
 */
const resumeTask = (record: TaskRecord) => {
  if (!record.resumeContext) {
    Message.warning('该任务没有可续做的上下文，请重新发起落库流程')
    return
  }
  router.push({ name: 'RiskExternalDataBacktrackPersist', query: { taskId: record.taskId } })
}

/** 重新发起任务（R89：失败任务可重新发起） */
const restartTask = (record: TaskRecord) => {
  Modal.info({
    title: '确认重新发起该任务？',
    content: `任务 ${record.taskId}（${record.taskType}）将重新进入队列排队执行，原失败记录保留。`,
    okText: '确认发起',
    onOk: () => {
      Message.success(`任务 ${record.taskId} 已重新发起，进入排队中`)
    },
  })
}

/** 终止疑似卡死任务（R91：系统不自动重跑，需人工终止） */
const terminateTask = (record: TaskRecord) => {
  Modal.warning({
    title: '确认终止疑似卡死的任务？',
    content: `任务 ${record.taskId} 执行时长已超过阈值 ${record.stuckThresholdMinutes} 分钟。终止后状态置为「失败」，系统不会自动重跑，如需继续请手动重新发起。`,
    okText: '确认终止',
    hideCancel: false,
    onOk: () => {
      Message.success(`任务 ${record.taskId} 已终止，状态置为失败`)
    },
  })
}

/** 文件大小格式化 */
const formatSize = (bytes: number) => {
  if (!bytes) return '0 B'
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`
}

onMounted(loadTasks)
</script>

<style scoped>
.task-list-page {
  padding: 0 16px;
}

.stat-row {
  margin-top: 16px;
}

.stat-card {
  padding: 14px 16px;
  text-align: center;
  background: var(--color-fill-1);
  border: 1px solid var(--color-neutral-2);
  border-radius: 6px;
  cursor: pointer;
  transition: border-color 0.12s ease;
}

.stat-card:hover,
.stat-card.active {
  border-color: rgb(var(--primary-6));
}

.stat-value {
  font-size: 22px;
  font-weight: 600;
  line-height: 30px;
}

.stat-label {
  margin-top: 2px;
  font-size: 12px;
  color: var(--color-text-3);
}

.list-card {
  margin-top: 16px;
}

.filter-bar {
  margin-bottom: 16px;
}

.mono {
  font-family: 'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
  font-size: 12px;
}

.dim {
  color: var(--color-text-3);
}

.stuck-tip {
  margin-top: 2px;
  font-size: 12px;
  line-height: 16px;
}

.fail-reason {
  color: rgb(var(--danger-6));
}

/* 任务详情抽屉：执行日志 */
.log-stage {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.log-message {
  font-size: 13px;
  color: var(--color-text-2);
  margin-top: 2px;
}

.log-time {
  font-size: 12px;
  color: var(--color-text-3);
  margin-top: 2px;
}

.application-section-title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.application-check {
  font-size: 12px;
  color: var(--color-text-2);
  line-height: 18px;
}

.sample-core-list {
  margin-top: 12px;
}

.sample-core-card {
  margin-bottom: 10px;
  padding: 10px 12px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
}

.sample-core-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.sample-core-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.sample-core-body {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}

.approval-steps {
  padding: 8px 4px 4px;
}

.fee-group {
  margin-bottom: 14px;
  padding: 10px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
}

.fee-group-title,
.storage-block-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.fee-group-total {
  margin-top: 8px;
  text-align: right;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.fee-total {
  margin: 4px 0 16px;
  padding: 10px;
  text-align: right;
  border-radius: 4px;
  background: rgb(var(--primary-1));
  color: rgb(var(--primary-6));
  font-size: 14px;
  font-weight: 600;
}

.storage-block-title {
  margin-top: 16px;
}

.flow-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.flow-panel {
  padding: 12px 14px;
  margin-top: 12px;
  border: 1px solid var(--color-neutral-3);
  border-radius: 4px;
  background: var(--color-fill-1);
}

.flow-panel-title {
  margin-bottom: 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-1);
}

.flow-form {
  max-width: 640px;
}

.flow-template-btn {
  float: right;
}

.flow-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid var(--color-neutral-3);
}

.flow-email-body {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: 12px;
  line-height: 18px;
  color: var(--color-text-2);
}

.flow-readonly-tip {
  margin-top: 10px;
  font-size: 12px;
  color: var(--color-text-3);
}
</style>

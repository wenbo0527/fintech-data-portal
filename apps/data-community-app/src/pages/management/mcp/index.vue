<template>
  <!-- @prd: mcp-blueprint -->
  <div class="mcp-blueprint">
    <PageHeader
      title="MCP 能力体系建设蓝图"
      sub-title="数据管理 · 内部员工「分析 / 查询 / 元数据获取」的 AI 原生访问层 · 方案可视化（Demo）"
    />

    <div class="intro-banner">
      <div class="intro-icon"><IconInfoCircle /></div>
      <div>
        <div class="intro-title">
          MCP 不是替换界面，而是增加一层 AI 原生访问入口
          <a-tag color="green" size="small" class="v2-badge">v5 · 知识维护已落地</a-tag>
        </div>
        <div class="intro-desc">
          让员工用自然语言安全地复用社区已有的查询与分析能力：不绕开治理、不重造能力、场景驱动而非接口驱动。
          已落地认证授权、协议能力、AI 安全、评估体系（P0），工具描述规范与语义层（P1），以及自助注册、SLO 运营、多 Server 网关与 SDK 生成（P2）。
        </div>
      </div>
    </div>

    <div class="anchor-nav">
      <span
        v-for="a in anchors"
        :key="a.id"
        class="anchor-chip"
        @click="scrollTo(a.id)"
      >{{ a.label }}</span>
    </div>

    <a-card id="sec-position" class="section-card" title="一、顶层定位与设计原则" :bordered="false">
      <div class="principle-grid">
        <div v-for="p in principles" :key="p.title" class="principle-item">
          <div class="principle-icon" :style="{ background: p.tone }">
            <component :is="iconMap[p.icon]" />
          </div>
          <div class="principle-text">
            <div class="principle-title">{{ p.title }}</div>
            <div class="principle-desc">{{ p.desc }}</div>
          </div>
        </div>
      </div>
    </a-card>

    <a-card id="sec-layers" class="section-card" title="二、能力分层模型（体系的骨架）" :bordered="false">
      <div class="section-hint">四层对应员工使用链路，同时是权限分级与上线顺序的依据：L1/L2 只读先上，L4 最后上。</div>
      <div class="layer-flow">
        <div v-for="layer in layers" :key="layer.level" class="layer-row">
          <div class="layer-badge" :style="{ background: layer.color }">{{ layer.level }}</div>
          <div class="layer-card" :style="{ background: layer.bg, borderLeftColor: layer.color }">
            <div class="layer-head">
              <span class="layer-name">{{ layer.name }}</span>
              <span class="layer-question">{{ layer.question }}</span>
              <a-tag :color="layer.primitiveTone" size="small">{{ layer.primitive }}</a-tag>
            </div>
            <div class="layer-modules">
              <a-tag v-for="m in layer.modules" :key="m" size="small" color="gray">{{ m }}</a-tag>
            </div>
            <div class="layer-tools">
              <span class="layer-tools-label">示例工具</span>
              <code v-for="t in layer.tools" :key="t" class="inline-code">{{ t }}</code>
            </div>
          </div>
        </div>
      </div>
    </a-card>

    <a-card id="sec-primitives" class="section-card" title="三、MCP 三原语在数字社区的落地" :bordered="false">
      <a-row :gutter="16">
        <a-col v-for="p in primitives" :key="p.name" :span="8">
          <div class="primitive-card" :style="{ borderTopColor: p.tone }">
            <div class="primitive-title">
              <component :is="iconMap[p.icon]" />
              <span>{{ p.name }}</span>
            </div>
            <div class="primitive-desc">{{ p.desc }}</div>
            <div class="primitive-examples">
              <code v-for="e in p.examples" :key="e">{{ e }}</code>
            </div>
          </div>
        </a-col>
      </a-row>
    </a-card>

    <a-card id="sec-tools" class="section-card" title="四、工具目录（初步清单）" :bordered="false">
      <div class="section-hint">一个工具 = 一个员工意图，不是一条 REST 接口。高风险工具默认 dry_run 并需二次确认。</div>
      <a-tabs v-model:active-key="activeToolTab">
        <a-tab-pane v-for="group in toolCatalog" :key="group.key" :title="group.tab">
          <div class="tab-layer">层级：{{ group.layer }}</div>
          <a-table :data="group.tools" :pagination="false" size="small">
            <template #columns>
              <a-table-column title="工具名" :width="220">
                <template #cell="{ record }"><code class="tool-name">{{ record.name }}</code></template>
              </a-table-column>
              <a-table-column title="说明" data-index="desc" />
              <a-table-column title="示例参数" :width="230">
                <template #cell="{ record }"><code class="param-code">{{ record.params }}</code></template>
              </a-table-column>
              <a-table-column title="权限" :width="130">
                <template #cell="{ record }"><a-tag size="small">{{ record.permission }}</a-tag></template>
              </a-table-column>
            </template>
          </a-table>
        </a-tab-pane>
      </a-tabs>
    </a-card>

    <a-card id="sec-maint" class="section-card maintenance-card" title="五、知识与接口维护体系（核心）" :bordered="false">
      <div class="maint-goal">核心目标：<b>维护一次，处处生效；变更可感知，腐化可拦截。</b></div>
      <a-radio-group v-model="maintenanceView" type="button" size="small" class="view-switch">
        <a-radio-button value="before">现状：三份真相</a-radio-button>
        <a-radio-button value="after">目标：单一事实源</a-radio-button>
      </a-radio-group>

      <div v-if="maintenanceView === 'before'" class="truth-grid">
        <div v-for="t in truthSources" :key="t.name" class="truth-item">
          <div class="truth-name">{{ t.name }}</div>
          <div class="truth-where">{{ t.where }}</div>
          <div class="truth-risk">风险：{{ t.risk }}</div>
        </div>
        <div class="truth-conclusion">三份真相各写各的 → 必然漂移，最终没人敢用。</div>
      </div>

      <div v-else class="maintenance-solution">
        <div class="pipeline-title">能力定义（YAML）作为唯一事实源 → 一次维护，四类产物自动生成</div>
        <div class="pipeline">
          <div class="source-node">
            <div class="source-name">能力定义</div>
            <code>capabilities/*.yaml</code>
            <div class="source-note">语义 / schema / 权限 / owner / 知识引用</div>
          </div>
          <div class="pipeline-arrow">→</div>
          <div class="output-grid">
            <div v-for="o in generatedOutputs" :key="o.name" class="output-node">
              <component :is="iconMap[o.icon]" class="output-icon" />
              <div class="output-name">{{ o.name }}</div>
              <div class="output-desc">{{ o.desc }}</div>
            </div>
          </div>
        </div>

        <div class="sub-block">
          <div class="subhead">CI 一致性守卫（扩展仓库已有的 verify 脚本模式）</div>
          <div class="guard-list">
            <div v-for="g in ciGuards" :key="g" class="guard-item"><IconCheckCircle /> {{ g }}</div>
          </div>
        </div>

        <div class="sub-block">
          <div class="subhead">知识维护闭环：调用日志反哺元数据</div>
          <div class="flow-row">
            <template v-for="(s, i) in feedbackSteps" :key="s.name">
              <div class="flow-step">
                <div class="flow-icon"><component :is="iconMap[s.icon]" /></div>
                <div class="flow-name">{{ s.name }}</div>
                <div class="flow-desc">{{ s.desc }}</div>
              </div>
              <div v-if="i < feedbackSteps.length - 1" class="flow-arrow">→</div>
            </template>
          </div>
        </div>

        <div class="governance-grid">
          <div v-for="g in governanceItems" :key="g.title" class="gov-item">
            <div class="gov-title"><component :is="iconMap[g.icon]" /> {{ g.title }}</div>
            <div class="gov-desc">{{ g.desc }}</div>
          </div>
        </div>
      </div>
    </a-card>

    <a-card id="sec-metadata" class="section-card" title="六、元数据维护体系（服务端语义层）" :bordered="false">
      <div class="section-hint">
        元数据是 MCP 的"燃料"：口径、列语义、资产、血缘、分级分类在此维护，能力只通过 knowledgeRefs 引用，不复制内容。
      </div>

      <div class="subhead">六类元数据的维护责任与 MCP 角色</div>
      <div class="metadata-domain-grid">
        <div v-for="d in metadataDomains" :key="d.name" class="metadata-domain-card" :style="{ borderTopColor: d.tone }">
          <div class="md-title"><component :is="iconMap[d.icon]" /> {{ d.name }}</div>
          <div class="md-desc">{{ d.desc }}</div>
          <div class="md-owner">维护方：{{ d.owner }}</div>
          <div class="md-role">MCP 角色：{{ d.mcpRole }}</div>
        </div>
      </div>

      <div class="subhead" style="margin-top: 24px;">元数据维护全流程（采集 → 建模 → 发布 → 影响分析 → MCP → 反哺）</div>
      <div class="metadata-flow">
        <template v-for="(s, i) in metadataFlow" :key="s.name">
          <div class="meta-flow-step">
            <div class="meta-flow-icon"><component :is="iconMap[s.icon]" /></div>
            <div class="meta-flow-name">{{ s.name }}</div>
            <div class="meta-flow-desc">{{ s.desc }}</div>
            <code class="meta-flow-artifact">{{ s.artifact }}</code>
          </div>
          <div v-if="i < metadataFlow.length - 1" class="meta-flow-arrow">→</div>
        </template>
      </div>

      <div class="subhead" style="margin-top: 24px;">服务端语义层能力（packages/semantic-server 已实现）</div>
      <div class="semantic-grid">
        <div v-for="s in semanticLayerCapabilities" :key="s.title" class="semantic-item">
          <div class="semantic-title">
            <component :is="iconMap[s.icon]" /> {{ s.title }}
            <a-tag color="green" size="small">{{ s.status }}</a-tag>
          </div>
          <div class="semantic-desc">{{ s.desc }}</div>
        </div>
      </div>

      <div class="subhead" style="margin-top: 24px;">元数据维护质量指标</div>
      <div class="quality-grid">
        <div v-for="q in metadataQuality" :key="q.label" class="quality-item">
          <div class="quality-value">{{ q.value }}</div>
          <div class="quality-label">{{ q.label }}</div>
          <div class="quality-note">{{ q.note }}</div>
        </div>
      </div>

      <div class="metadata-note">
        <IconInfoCircle /> 变更影响示例：指标口径 active_user 从 v1.0.0 → v1.1.0，自动定位到
        <code>get_metric_definition</code>、<code>query_metrics</code> 等引用能力，触发 golden set 回放验证。
      </div>
    </a-card>

    <a-card id="sec-knowledge" class="section-card" title="七、知识维护体系（独立知识层）" :bordered="false">
      <div class="section-hint">
        知识维护 ≠ 元数据维护：这里管理 FAQ、使用指南、操作经验与口径解读，全部版本化 + 审核 + 按需召回。
      </div>

      <div class="subhead">知识类型（从结构化术语扩展到非结构化知识）</div>
      <div class="knowledge-type-grid">
        <div v-for="k in knowledgeTypes" :key="k.name" class="knowledge-type-card" :style="{ borderTopColor: k.tone }">
          <div class="kt-name">{{ k.name }}</div>
          <div class="kt-desc">{{ k.desc }}</div>
          <code class="kt-example">{{ k.example }}</code>
        </div>
      </div>

      <div class="subhead" style="margin-top: 24px;">知识维护闭环（发现缺口 → 反哺 → 审核 → 发布 → 召回）</div>
      <div class="knowledge-flow">
        <template v-for="(s, i) in knowledgeLifecycle" :key="s.name">
          <div class="kf-step">
            <div class="kf-icon"><component :is="iconMap[s.icon]" /></div>
            <div class="kf-name">{{ s.name }}</div>
            <div class="kf-desc">{{ s.desc }}</div>
          </div>
          <div v-if="i < knowledgeLifecycle.length - 1" class="kf-arrow">→</div>
        </template>
      </div>

      <div class="subhead" style="margin-top: 24px;">知识维护 vs 元数据维护（边界）</div>
      <a-table :data="knowledgeVsMetadata" :pagination="false" size="small">
        <template #columns>
          <a-table-column title="维度" data-index="dimension" :width="120" />
          <a-table-column title="知识维护" data-index="knowledge">
            <template #cell="{ record }"><a-tag color="blue" size="small">知识</a-tag> {{ record.knowledge }}</template>
          </a-table-column>
          <a-table-column title="元数据维护" data-index="metadata">
            <template #cell="{ record }"><a-tag color="cyan" size="small">元数据</a-tag> {{ record.metadata }}</template>
          </a-table-column>
        </template>
      </a-table>

      <div class="metadata-note">
        <IconInfoCircle /> 已落地 <code>packages/knowledge-server</code>：知识条目 schema（版本 / 审核 / 归档替代）、
        <code>detectKnowledgeGaps</code> 反哺闭环、<code>retrieve</code> top-N 召回 + 信任边界。
        能力通过 <code>faq://</code> / <code>knowledge://</code> 引用知识，不再复制内容。
      </div>
    </a-card>

    <a-card id="sec-delivery" class="section-card" title="八、单一事实源落地链路（最后一公里）" :bordered="false">
      <div class="section-hint">
        蓝图的脊柱已打通：从 YAML 事实源到可运行 Server，全程维护一次、处处生效，杜绝手写工具定义。
      </div>
      <div class="delivery-flow">
        <template v-for="(s, i) in deliveryPipeline" :key="s.name">
          <div class="delivery-step">
            <div class="delivery-icon"><component :is="iconMap[s.icon]" /></div>
            <div class="delivery-name">{{ s.name }}</div>
            <code class="delivery-cmd">{{ s.command }}</code>
            <div class="delivery-desc">{{ s.desc }}</div>
            <div class="delivery-artifact">{{ s.artifact }}</div>
          </div>
          <div v-if="i < deliveryPipeline.length - 1" class="delivery-arrow">→</div>
        </template>
      </div>

      <div class="subhead" style="margin-top: 24px;">CI 守卫检查项（pnpm verify）</div>
      <div class="guard-list">
        <div v-for="g in verifyChecks" :key="g" class="guard-item"><IconCheckCircle /> {{ g }}</div>
      </div>

      <div class="subhead" style="margin-top: 24px;">传输层与运行入口</div>
      <div class="transport-grid">
        <div v-for="t in transportModes" :key="t.name" class="transport-card" :style="{ borderTopColor: t.tone }">
          <div class="transport-name">{{ t.name }}</div>
          <div class="transport-desc">{{ t.desc }}</div>
          <code class="transport-cmd">{{ t.command }}</code>
        </div>
      </div>

      <div class="subhead" style="margin-top: 24px;">Skill over MCP（原子能力 → 任务剧本 → 维护治理）</div>
      <div class="skill-mcp-grid">
        <div v-for="(s, i) in skillOverMcp" :key="s.layer" class="skill-mcp-card" :style="{ borderTopColor: s.tone }">
          <div class="smc-layer">{{ s.layer }}</div>
          <div class="smc-desc">{{ s.desc }}</div>
          <div v-for="item in s.items" :key="item" class="smc-item">✓ {{ item }}</div>
          <router-link v-if="i === 1" :to="{ name: 'skill-maintain' }" class="smc-link">进入技能维护 →</router-link>
        </div>
      </div>

      <div class="subhead" style="margin-top: 24px;">JSON-RPC 方法覆盖（三原语已全部接入运行时）</div>
      <div class="rpc-grid">
        <div v-for="g in jsonRpcMethods" :key="g.group" class="rpc-card" :style="{ borderTopColor: g.tone }">
          <div class="rpc-group">{{ g.group }}</div>
          <code v-for="m in g.methods" :key="m" class="rpc-method">{{ m }}</code>
        </div>
      </div>
    </a-card>

    <a-card id="sec-upgrade" class="section-card" title="九、工程化升级（P0 / P1 / P2 全部完成）" :bordered="false">
      <div class="section-hint">
        对照 MCP 规范与 AI 数据平台行业实践补齐的六项升级：P0 是上线门槛，P1 是质量提升，P2 是平台化运营，现均已落地。
      </div>
      <div class="upgrade-grid">
        <div v-for="u in upgradeItems" :key="u.title" class="upgrade-card">
          <div class="upgrade-head">
            <span class="upgrade-phase" :style="{ background: u.tone }">{{ u.phase }}</span>
            <component :is="iconMap[u.icon]" class="upgrade-icon" :style="{ color: u.tone }" />
            <span class="upgrade-title">{{ u.title }}</span>
          </div>
          <div class="upgrade-shift">
            <div class="shift-current">{{ u.current }}</div>
            <div class="shift-arrow">→</div>
            <div class="shift-target">{{ u.target }}</div>
          </div>
          <ul class="upgrade-points">
            <li v-for="pt in u.points" :key="pt">{{ pt }}</li>
          </ul>
        </div>
      </div>
    </a-card>

    <a-card id="sec-benchmark" class="section-card" title="十、行业对标定位" :bordered="false">
      <a-table :data="benchmarks" :pagination="false" size="small">
        <template #columns>
          <a-table-column title="对标对象" data-index="name" :width="220">
            <template #cell="{ record }"><b>{{ record.name }}</b></template>
          </a-table-column>
          <a-table-column title="我们强在" data-index="strength">
            <template #cell="{ record }"><a-tag color="green" size="small">优势</a-tag> {{ record.strength }}</template>
          </a-table-column>
          <a-table-column title="需补强" data-index="gap">
            <template #cell="{ record }"><a-tag color="red" size="small">差距</a-tag> {{ record.gap }}</template>
          </a-table-column>
        </template>
      </a-table>
    </a-card>

    <a-card id="sec-phases" class="section-card" title="十一、工程化升级路线" :bordered="false">
      <div class="phases-grid">
        <div v-for="ph in upgradePhases" :key="ph.phase" class="phase-col" :class="{ 'phase-gate': ph.gate }">
          <div class="phase-col-head">
            <span class="phase-col-badge">{{ ph.phase }}</span>
            <span class="phase-col-title">{{ ph.title }}</span>
            <a-tag v-if="ph.gate" color="red" size="small">上线门槛</a-tag>
          </div>
          <ul class="phase-items">
            <li v-for="it in ph.items" :key="it"><IconCheckCircle class="phase-item-check" /> {{ it }}</li>
          </ul>
        </div>
      </div>
    </a-card>

    <a-card id="sec-roadmap" class="section-card" title="十二、能力建设路线" :bordered="false">
      <div class="roadmap">
        <template v-for="(r, i) in roadmap" :key="r.phase">
          <div class="roadmap-item">
            <div class="phase-badge" :style="{ background: r.tone }">{{ r.phase }}</div>
            <div class="roadmap-title">{{ r.title }}</div>
            <div class="roadmap-goal">{{ r.goal }}</div>
            <div class="roadmap-output">产出：{{ r.output }}</div>
          </div>
          <div v-if="i < roadmap.length - 1" class="roadmap-arrow">→</div>
        </template>
      </div>
    </a-card>

    <a-card id="sec-arch" class="section-card" title="十三、架构落点" :bordered="false">
      <div class="arch-layout">
        <pre class="tree-block">{{ directoryTree }}</pre>
        <div class="arch-notes">
          <div class="arch-note-title">关键约定</div>
          <ul>
            <li><b>能力注册中心</b>是体系脊柱：schema / handler / 权限 / 审计 / dry_run 统一声明。</li>
            <li><b>mcp-server</b> 只加载 generated 产物，禁止手写工具定义，杜绝新的真相源。</li>
            <li>鉴权接企业 SSO/OAuth，替代 demo 的 localStorage token；每次调用写 OperationLog。</li>
            <li>认证采用 OAuth 2.1 + per-tool scope + audience 校验，不走简单 token passthrough。</li>
            <li>本地 stdio 调试，员工侧 Streamable HTTP 挂 nginx <code>/mcp</code> 路径，协议版本锁定管理。</li>
          </ul>
        </div>
      </div>
    </a-card>

    <div class="page-footer">本页为方案可视化展示（Demo），内容为静态蓝图，不代表相关能力已上线。</div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import PageHeader from '@/components-dca/common/PageHeader.vue'
import {
  IconSafe,
  IconLoop,
  IconExperiment,
  IconBook,
  IconThunderbolt,
  IconCode,
  IconEdit,
  IconSync,
  IconCheckCircle,
  IconEye,
  IconRefresh,
  IconCalendar,
  IconUser,
  IconCloud,
  IconStorage,
  IconLink,
  IconInfoCircle
} from '@arco-design/web-vue/es/icon'
import {
  principles,
  layers,
  primitives,
  toolCatalog,
  truthSources,
  generatedOutputs,
  ciGuards,
  feedbackSteps,
  governanceItems,
  roadmap,
  directoryTree,
  upgradeItems,
  benchmarks,
  upgradePhases,
  metadataDomains,
  metadataFlow,
  semanticLayerCapabilities,
  metadataQuality,
  deliveryPipeline,
  transportModes,
  jsonRpcMethods,
  skillOverMcp,
  verifyChecks,
  knowledgeTypes,
  knowledgeLifecycle,
  knowledgeVsMetadata
} from './blueprint'

const iconMap: Record<string, any> = {
  safe: IconSafe,
  loop: IconLoop,
  experiment: IconExperiment,
  book: IconBook,
  thunderbolt: IconThunderbolt,
  code: IconCode,
  edit: IconEdit,
  sync: IconSync,
  check: IconCheckCircle,
  eye: IconEye,
  refresh: IconRefresh,
  cloud: IconCloud,
  calendar: IconCalendar,
  user: IconUser,
  storage: IconStorage,
  link: IconLink
}

const maintenanceView = ref<'before' | 'after'>('after')
const activeToolTab = ref(toolCatalog[0]?.key ?? 'metadata')

const anchors = [
  { id: 'sec-position', label: '定位原则' },
  { id: 'sec-layers', label: '能力分层' },
  { id: 'sec-primitives', label: '三原语' },
  { id: 'sec-tools', label: '工具目录' },
  { id: 'sec-maint', label: '维护体系' },
  { id: 'sec-metadata', label: '元数据维护' },
  { id: 'sec-knowledge', label: '知识维护' },
  { id: 'sec-delivery', label: '落地链路' },
  { id: 'sec-upgrade', label: '工程化升级' },
  { id: 'sec-benchmark', label: '行业对标' },
  { id: 'sec-phases', label: '升级路线' },
  { id: 'sec-roadmap', label: '建设路线' },
  { id: 'sec-arch', label: '架构落点' }
]

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<style scoped>
.mcp-blueprint {
  padding: 16px 24px 32px;
  background: #f5f5f5;
  min-height: 100vh;
}

.intro-banner {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 18px 20px;
  margin-bottom: 16px;
  border-radius: 8px;
  background: linear-gradient(100deg, #e8f3ff 0%, #f0f5ff 100%);
  border: 1px solid #bedaff;
}

.intro-icon {
  font-size: 22px;
  color: #165dff;
  line-height: 1.2;
}

.intro-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--subapp-text-primary);
  margin-bottom: 6px;
}

.intro-desc {
  font-size: 13px;
  color: #4e5969;
  line-height: 1.6;
}

.section-card {
  margin-bottom: 16px;
  border-radius: 8px;
}

.section-hint {
  font-size: 13px;
  color: #86909c;
  margin-bottom: 16px;
}

/* 原则 */
.principle-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.principle-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.principle-icon {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 20px;
  flex-shrink: 0;
}

.principle-title {
  font-size: 15px;
  font-weight: 600;
  margin-bottom: 6px;
}

.principle-desc {
  font-size: 13px;
  color: #4e5969;
  line-height: 1.6;
}

/* 能力分层 */
.layer-flow {
  padding-top: 4px;
}

.layer-row {
  position: relative;
  display: flex;
  gap: 16px;
  padding-bottom: 14px;
}

.layer-row:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 27px;
  top: 58px;
  bottom: 0;
  width: 2px;
  background: #c9cdd4;
}

.layer-badge {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  color: #fff;
  font-weight: 700;
  font-size: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  z-index: 1;
}

.layer-card {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-left: 4px solid;
  border-radius: 6px;
  padding: 12px 16px;
}

.layer-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 10px;
}

.layer-name {
  font-size: 16px;
  font-weight: 600;
}

.layer-question {
  font-size: 13px;
  color: #4e5969;
  flex: 1;
}

.layer-modules {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.layer-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.layer-tools-label {
  font-size: 12px;
  color: #86909c;
}

.inline-code {
  font-size: 12px;
  color: #165dff;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 4px;
  padding: 2px 6px;
}

/* 三原语 */
.primitive-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 16px;
  height: 100%;
  background: #fff;
}

.primitive-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 10px;
}

.primitive-desc {
  font-size: 13px;
  color: #4e5969;
  line-height: 1.6;
  min-height: 62px;
}

.primitive-examples {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.primitive-examples code {
  font-size: 12px;
  color: #4e5969;
  background: #f2f3f5;
  padding: 3px 6px;
  border-radius: 4px;
}

/* 工具目录 */
.tab-layer {
  font-size: 13px;
  color: #165dff;
  background: #f0f5ff;
  border-radius: 4px;
  padding: 6px 10px;
  margin-bottom: 12px;
  display: inline-block;
}

.tool-name {
  color: #165dff;
  font-weight: 600;
}

.param-code {
  color: #4e5969;
  font-size: 12px;
}

/* 维护体系 */
.maintenance-card {
  background: linear-gradient(180deg, #fbfcff 0%, #fff 100%);
}

.maint-goal {
  font-size: 14px;
  color: #4e5969;
  margin-bottom: 12px;
}

.maint-goal b {
  color: #165dff;
}

.view-switch {
  margin-bottom: 16px;
}

.truth-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.truth-item {
  border: 1px solid #f7c9c9;
  background: #fff7f7;
  border-radius: 6px;
  padding: 14px;
}

.truth-name {
  font-weight: 600;
  font-size: 15px;
  margin-bottom: 8px;
}

.truth-where {
  font-size: 12px;
  color: #4e5969;
  font-family: monospace;
  margin-bottom: 8px;
}

.truth-risk {
  font-size: 12px;
  color: #f53f3f;
  line-height: 1.5;
}

.truth-conclusion {
  grid-column: 1 / -1;
  text-align: center;
  color: #f53f3f;
  font-weight: 600;
  padding: 12px;
  background: #fff7f7;
  border-radius: 6px;
}

.pipeline-title,
.subhead {
  font-size: 14px;
  font-weight: 600;
  color: var(--subapp-text-primary);
  margin-bottom: 12px;
}

.pipeline {
  display: flex;
  align-items: stretch;
  gap: 16px;
  margin-bottom: 20px;
}

.source-node {
  width: 220px;
  flex-shrink: 0;
  border: 2px solid #165dff;
  background: #f0f5ff;
  border-radius: 8px;
  padding: 16px;
  text-align: center;
}

.source-name {
  font-size: 16px;
  font-weight: 600;
  color: #165dff;
  margin-bottom: 8px;
}

.source-node code {
  display: block;
  font-size: 12px;
  color: #4e5969;
  word-break: break-all;
  margin-bottom: 8px;
}

.source-note {
  font-size: 12px;
  color: #86909c;
  line-height: 1.5;
}

.pipeline-arrow {
  display: flex;
  align-items: center;
  font-size: 28px;
  color: #165dff;
}

.output-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}

.output-node {
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px 8px;
  text-align: center;
  background: #fff;
}

.output-icon {
  font-size: 22px;
  color: #165dff;
}

.output-name {
  font-size: 13px;
  font-weight: 600;
  margin: 6px 0;
}

.output-desc {
  font-size: 11px;
  color: #86909c;
  line-height: 1.5;
}

.sub-block {
  margin-bottom: 20px;
}

.guard-list {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px 16px;
}

.guard-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: #4e5969;
}

.guard-item :deep(svg) {
  color: #00b42a;
  flex-shrink: 0;
}

.flow-row {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.flow-step {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px 8px;
  text-align: center;
  background: #fff;
}

.flow-icon {
  font-size: 20px;
  color: #165dff;
}

.flow-name {
  font-size: 13px;
  font-weight: 600;
  margin: 4px 0;
}

.flow-desc {
  font-size: 11px;
  color: #86909c;
}

.flow-arrow {
  display: flex;
  align-items: center;
  color: #165dff;
  font-size: 18px;
}

.governance-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.gov-item {
  border: 1px solid #e5e6eb;
  border-left: 3px solid #722ed1;
  border-radius: 6px;
  padding: 12px 14px;
  background: #fff;
}

.gov-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.gov-desc {
  font-size: 12px;
  color: #4e5969;
  line-height: 1.6;
}

/* 路线 */
.roadmap {
  display: flex;
  align-items: stretch;
  gap: 6px;
}

.roadmap-item {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 14px 12px;
  background: #fff;
}

.phase-badge {
  display: inline-block;
  color: #fff;
  font-weight: 700;
  font-size: 13px;
  border-radius: 12px;
  padding: 2px 10px;
  margin-bottom: 8px;
}

.roadmap-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 6px;
}

.roadmap-goal {
  font-size: 12px;
  color: #4e5969;
  line-height: 1.5;
  min-height: 36px;
}

.roadmap-output {
  font-size: 11px;
  color: #86909c;
  margin-top: 8px;
}

.roadmap-arrow {
  display: flex;
  align-items: center;
  color: #c9cdd4;
  font-size: 18px;
}

/* 架构 */
.arch-layout {
  display: flex;
  gap: 20px;
}

.tree-block {
  flex: 1;
  margin: 0;
  background: #1e1e1e;
  color: #d4d4d4;
  padding: 16px;
  border-radius: 6px;
  font-family: 'Monaco', 'Menlo', monospace;
  font-size: 12px;
  line-height: 1.7;
  overflow-x: auto;
}

.arch-notes {
  flex: 1;
}

.arch-note-title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 10px;
}

.arch-notes ul {
  padding-left: 18px;
  margin: 0;
}

.arch-notes li {
  font-size: 13px;
  color: #4e5969;
  line-height: 1.8;
  margin-bottom: 6px;
}

.arch-notes code {
  color: #165dff;
  background: #f2f3f5;
  padding: 1px 4px;
  border-radius: 3px;
}

/* 知识维护 */
.knowledge-type-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 10px;
}

.knowledge-type-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 10px;
  background: #fff;
}

.kt-name {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.kt-desc {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.5;
  min-height: 32px;
}

.kt-example {
  display: block;
  font-size: 10px;
  color: #722ed1;
  background: #f7f9ff;
  border-radius: 3px;
  padding: 4px 6px;
  margin-top: 6px;
  word-break: break-all;
}

.knowledge-flow {
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.kf-step {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 10px 8px;
  text-align: center;
  background: linear-gradient(180deg, #f0f5ff 0%, #fff 100%);
}

.kf-icon {
  font-size: 18px;
  color: #165dff;
}

.kf-name {
  font-size: 12px;
  font-weight: 600;
  margin: 4px 0;
}

.kf-desc {
  font-size: 10px;
  color: #4e5969;
  line-height: 1.4;
}

.kf-arrow {
  display: flex;
  align-items: center;
  color: #165dff;
  font-size: 16px;
}

/* 落地链路 */
.delivery-flow {
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.delivery-step {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px 8px;
  text-align: center;
  background: linear-gradient(180deg, #f7f9ff 0%, #fff 100%);
}

.delivery-icon {
  font-size: 20px;
  color: #165dff;
}

.delivery-name {
  font-size: 13px;
  font-weight: 600;
  margin: 6px 0;
}

.delivery-cmd {
  display: block;
  font-size: 11px;
  color: #722ed1;
  background: #f2f3f5;
  border-radius: 3px;
  padding: 3px 5px;
  word-break: break-all;
  margin-bottom: 6px;
}

.delivery-desc {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.5;
  min-height: 32px;
}

.delivery-artifact {
  font-size: 11px;
  color: #00b42a;
  font-weight: 600;
  margin-top: 6px;
}

.delivery-arrow {
  display: flex;
  align-items: center;
  color: #165dff;
  font-size: 18px;
}

.transport-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.transport-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.transport-name {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 6px;
}

.transport-desc {
  font-size: 12px;
  color: #4e5969;
  margin-bottom: 8px;
}

.transport-cmd {
  display: block;
  font-size: 11px;
  color: #165dff;
  background: #f2f3f5;
  border-radius: 3px;
  padding: 6px 8px;
  word-break: break-all;
}

.skill-mcp-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.skill-mcp-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.smc-layer {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.smc-desc {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.6;
  margin-bottom: 8px;
}

.smc-item {
  font-size: 11px;
  color: #165dff;
  margin-bottom: 3px;
}

.smc-link {
  display: inline-block;
  font-size: 11px;
  color: #722ed1;
  margin-top: 8px;
}

.rpc-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.rpc-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.rpc-group {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 8px;
}

.rpc-method {
  display: block;
  font-size: 11px;
  color: #165dff;
  background: #f7f9ff;
  border-radius: 3px;
  padding: 4px 8px;
  margin-bottom: 4px;
}

/* 元数据维护体系 */
.metadata-domain-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.metadata-domain-card {
  border: 1px solid #e5e6eb;
  border-top: 3px solid;
  border-radius: 6px;
  padding: 12px;
  background: #fff;
}

.md-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 8px;
}

.md-desc {
  font-size: 12px;
  color: #4e5969;
  line-height: 1.5;
  margin-bottom: 8px;
}

.md-owner,
.md-role {
  font-size: 11px;
  color: #86909c;
  line-height: 1.6;
}

.md-role {
  color: #165dff;
}

.metadata-flow {
  display: flex;
  align-items: stretch;
  gap: 4px;
}

.meta-flow-step {
  flex: 1;
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 10px 8px;
  text-align: center;
  background: #f7f9ff;
}

.meta-flow-icon {
  font-size: 18px;
  color: #165dff;
}

.meta-flow-name {
  font-size: 13px;
  font-weight: 600;
  margin: 4px 0;
}

.meta-flow-desc {
  font-size: 11px;
  color: #4e5969;
  line-height: 1.5;
  min-height: 32px;
}

.meta-flow-artifact {
  display: block;
  font-size: 10px;
  color: #722ed1;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 3px;
  padding: 2px 4px;
  margin-top: 6px;
  word-break: break-all;
}

.meta-flow-arrow {
  display: flex;
  align-items: center;
  color: #165dff;
  font-size: 16px;
}

.semantic-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 10px;
}

.semantic-item {
  border: 1px solid #e5e6eb;
  border-left: 3px solid #00b42a;
  border-radius: 6px;
  padding: 10px 12px;
  background: #fff;
}

.semantic-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
}

.semantic-desc {
  font-size: 12px;
  color: #4e5969;
  line-height: 1.6;
}

.quality-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.quality-item {
  border: 1px solid #e5e6eb;
  border-radius: 6px;
  padding: 12px;
  text-align: center;
  background: #fff;
}

.quality-value {
  font-size: 22px;
  font-weight: 700;
  color: #165dff;
}

.quality-label {
  font-size: 13px;
  font-weight: 600;
  margin: 4px 0;
}

.quality-note {
  font-size: 11px;
  color: #86909c;
}

.metadata-note {
  margin-top: 16px;
  padding: 10px 14px;
  border-radius: 6px;
  background: #f0f5ff;
  border: 1px solid #bedaff;
  font-size: 12px;
  color: #4e5969;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.metadata-note code {
  color: #165dff;
  background: #fff;
  padding: 1px 4px;
  border-radius: 3px;
}

/* 锚点导航 */
.anchor-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}

.anchor-chip {
  font-size: 12px;
  color: #4e5969;
  background: #fff;
  border: 1px solid #e5e6eb;
  border-radius: 14px;
  padding: 4px 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.anchor-chip:hover {
  color: #165dff;
  border-color: #165dff;
  background: #f0f5ff;
}

.v2-badge {
  margin-left: 8px;
  vertical-align: 2px;
}

/* 工程化升级卡片 */
.upgrade-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.upgrade-card {
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 14px;
  background: #fff;
}

.upgrade-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.upgrade-phase {
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  border-radius: 10px;
  padding: 1px 8px;
}

.upgrade-icon {
  font-size: 18px;
}

.upgrade-title {
  font-size: 14px;
  font-weight: 600;
}

.upgrade-shift {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  font-size: 12px;
}

.shift-current {
  flex: 1;
  color: #f53f3f;
  background: #fff7f7;
  border: 1px solid #f7c9c9;
  border-radius: 4px;
  padding: 6px 8px;
  line-height: 1.4;
}

.shift-target {
  flex: 1.2;
  color: #00b42a;
  background: #e8ffea;
  border: 1px solid #b7ecbf;
  border-radius: 4px;
  padding: 6px 8px;
  line-height: 1.4;
}

.shift-arrow {
  color: #86909c;
  flex-shrink: 0;
}

.upgrade-points {
  margin: 0;
  padding-left: 16px;
}

.upgrade-points li {
  font-size: 12px;
  color: #4e5969;
  line-height: 1.7;
  margin-bottom: 2px;
}

/* 升级路线 */
.phases-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.phase-col {
  border: 1px solid #e5e6eb;
  border-radius: 8px;
  padding: 14px;
  background: #fff;
}

.phase-col.phase-gate {
  border-color: #f53f3f;
  background: #fffafa;
}

.phase-col-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.phase-col-badge {
  color: #fff;
  background: #165dff;
  font-size: 12px;
  font-weight: 700;
  border-radius: 10px;
  padding: 1px 8px;
}

.phase-gate .phase-col-badge {
  background: #f53f3f;
}

.phase-col-title {
  font-size: 14px;
  font-weight: 600;
  flex: 1;
}

.phase-items {
  margin: 0;
  padding-left: 0;
  list-style: none;
}

.phase-items li {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 12px;
  color: #4e5969;
  line-height: 1.6;
  margin-bottom: 6px;
}

.phase-item-check {
  color: #00b42a;
  flex-shrink: 0;
  margin-top: 2px;
}

.page-footer {
  text-align: center;
  font-size: 12px;
  color: #c9cdd4;
  padding-top: 8px;
}
</style>

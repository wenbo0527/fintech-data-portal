<template>
  <a-result status="success" title="陪跑计划已创建" :subtitle="subtitle">
    <template #extra>
      <a-space>
        <a-button @click="emit('prev')">返回修改</a-button>
        <a-button type="primary" @click="goResult">查看陪跑结果</a-button>
      </a-space>
    </template>
  </a-result>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import type { FormData } from '@/types/accompany'

const props = defineProps<{ formData: FormData; step?: number }>()
const emit = defineEmits<{ (e: 'prev'): void }>()
const router = useRouter()

const goResult = () => router.push('/accompany/result')

const subtitle = computed(() => {
  const name = props.formData?.basic?.name || '未命名陪跑'
  return `「${name}」已保存，可继续查看陪跑结果或返回修改配置。`
})
</script>

<template>
  <div class="data-standard-page">
    <a-spin v-if="redirecting" />
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
const redirecting = ref(true)

onMounted(() => {
  router.replace('/management/data-standard/standards')
})
</script>

<style scoped>
.data-standard-page {
  min-height: 200px;
}
</style>

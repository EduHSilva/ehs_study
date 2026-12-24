<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '../composables/useI18n'
import { useCredits } from '../features/credits/useCredits'

const { t } = useI18n()
const {
  status,
  loading,
  limitPrompt,
  purchasing,
  purchaseError,
  purchase,
  closeLimitPrompt,
  refresh,
  limitMessage,
  priceLabel
} = useCredits()

const admin = computed(() => status.value?.admin === true)
const balance = computed(() => status.value?.creditsBalance ?? 0)
const price = computed(() => priceLabel())
const message = computed(() => (limitPrompt.value ? limitMessage(limitPrompt.value) : ''))
const featureLabel = computed(() => {
  const feature = limitPrompt.value?.feature
  if (feature === 'abntReview') return t('creditsAbntLabel')
  if (feature === 'simulation') return t('creditsSimulationLabel')
  return ''
})
const tryAgain = () => { closeLimitPrompt() }
</script>

<template>
  <div v-if="limitPrompt" class="modal-backdrop" @click.self="closeLimitPrompt" @keydown.esc.stop="closeLimitPrompt">
    <div class="modal limit-modal" role="dialog" aria-modal="true" aria-labelledby="plan-limit-title" aria-describedby="plan-limit-message">
      <h2 id="plan-limit-title">{{ t('planLimitTitle') }}</h2>
      <p v-if="featureLabel" class="limit-feature">{{ featureLabel }}</p>
      <p id="plan-limit-message" class="limit-message">{{ message }}</p>

      <template v-if="admin">
        <div class="modal-actions">
          <button class="button" type="button" @click="closeLimitPrompt">{{ t('planLimitClose') }}</button>
        </div>
      </template>
      <template v-else-if="balance > 0">
        <p class="limit-hint">{{ t('planLimitWithCredits', { count: balance }) }}</p>
        <div class="modal-actions">
          <button class="link" type="button" :disabled="loading" @click="refresh()">{{ t('creditsRefresh') }}</button>
          <button class="button" type="button" @click="tryAgain">{{ t('planLimitTryAgain') }}</button>
        </div>
      </template>
      <template v-else>
        <p class="limit-hint">{{ t('planLimitBuyHint', { price }) }}</p>
        <p v-if="purchaseError" class="modal-error" role="alert">{{ purchaseError }}</p>
        <div class="modal-actions">
          <button class="link" type="button" :disabled="purchasing" @click="closeLimitPrompt">{{ t('planLimitClose') }}</button>
          <button class="button" type="button" :disabled="purchasing" @click="purchase()">
            {{ purchasing ? t('creditsBuying') : t('creditsBuy', { price }) }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.limit-modal{display:grid;gap:10px}
.limit-feature{margin:0;color:var(--color-primary);font-size:12px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
.limit-modal > p{margin:0}
.limit-message{color:var(--color-text);font-size:14px;line-height:1.55}
.limit-hint{color:var(--color-muted);font-size:13px;line-height:1.5}
.limit-modal .modal-actions{margin-top:6px}
</style>

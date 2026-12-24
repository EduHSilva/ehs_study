<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from '../composables/useI18n'
import { useCredits } from '../features/credits/useCredits'
import { formatCreditPrice } from '../features/credits/creditsFormat'

const props = withDefaults(defineProps<{ variant?: 'bar' | 'card' }>(), { variant: 'bar' })

const { t } = useI18n()
const {
  status,
  loading,
  error,
  purchasing,
  purchaseError,
  returnNotice,
  refresh,
  purchase,
  dismissReturnNotice
} = useCredits()

onMounted(() => { void refresh() })

const admin = computed(() => status.value?.admin === true)
const balance = computed(() => status.value?.creditsBalance ?? 0)
const price = computed(() => formatCreditPrice(status.value?.creditPriceCents ?? 500))
const abnt = computed(() => status.value?.features.abntReview ?? { used: 0, limit: 0 })
const simulation = computed(() => status.value?.features.simulation ?? { used: 0, limit: 0 })
</script>

<template>
  <div class="credits-panel" :class="props.variant === 'card' ? 'card credits-card' : 'credits-bar'">
    <p v-if="returnNotice" class="credits-notice" :class="returnNotice" role="status">
      <span>{{ returnNotice === 'success' ? t('creditsReturnSuccess') : t('creditsReturnPending') }}</span>
      <button v-if="returnNotice === 'pending'" class="link" type="button" :disabled="loading" @click="refresh()">{{ t('creditsRefresh') }}</button>
      <button class="link" type="button" :aria-label="t('creditsDismiss')" @click="dismissReturnNotice()">{{ t('planLimitClose') }}</button>
    </p>

    <template v-if="props.variant === 'card'">
      <div class="credits-card-head">
        <div>
          <h2>{{ t('creditsTitle') }}</h2>
          <p class="muted">{{ t('creditsFreeLimitHint') }}</p>
        </div>
        <button class="link" type="button" :disabled="loading" @click="refresh()">{{ t('creditsRefresh') }}</button>
      </div>

      <p v-if="loading && !status" class="muted credits-loading">{{ t('creditsLoading') }}</p>
      <p v-else-if="error && !status" class="sync-error">
        {{ error }} <button type="button" @click="refresh()">{{ t('retry') }}</button>
      </p>
      <template v-else-if="status">
        <p v-if="admin" class="credits-admin">{{ t('creditsAdminUnlimited') }}</p>
        <template v-else>
          <div class="credits-grid">
            <div class="credits-stat">
              <small>{{ t('creditsAbntLabel') }}</small>
              <strong>{{ t('creditsUsage', { used: abnt.used, limit: abnt.limit }) }}</strong>
            </div>
            <div class="credits-stat">
              <small>{{ t('creditsSimulationLabel') }}</small>
              <strong>{{ t('creditsUsage', { used: simulation.used, limit: simulation.limit }) }}</strong>
            </div>
            <div class="credits-stat">
              <small>{{ t('creditsBalanceLabel') }}</small>
              <strong>{{ t('creditsBalanceCount', { count: balance }) }}</strong>
            </div>
          </div>
          <p class="muted credits-hint">{{ t('creditsSharedHint') }}</p>
          <p class="muted credits-hint">{{ t('creditsPriceHint', { price }) }}</p>
          <p v-if="purchaseError" class="form-error" role="alert">{{ purchaseError }}</p>
          <button class="button credits-buy" type="button" :disabled="purchasing" @click="purchase()">
            {{ purchasing ? t('creditsBuying') : t('creditsBuy', { price }) }}
          </button>
        </template>
        <p v-if="error" class="sync-error credits-inline-error">
          {{ error }} <button type="button" @click="refresh()">{{ t('retry') }}</button>
        </p>
      </template>
    </template>

    <template v-else>
      <div v-if="loading && !status" class="credits-row">
        <span class="credits-badge">{{ t('creditsTitle') }}</span>
        <span class="muted">{{ t('creditsLoading') }}</span>
      </div>
      <div v-else-if="error && !status" class="credits-row">
        <span class="sync-error">{{ error }} <button type="button" @click="refresh()">{{ t('retry') }}</button></span>
      </div>
      <template v-else-if="status">
        <div class="credits-row">
          <span class="credits-badge">{{ admin ? t('creditsTitle') : t('creditsFreePlan') }}</span>
          <template v-if="admin">
            <strong class="credits-admin-inline">{{ t('creditsAdminUnlimited') }}</strong>
          </template>
          <template v-else>
            <span class="credits-item">
              <small>{{ t('creditsAbntLabel') }}</small>
              <strong>{{ t('creditsUsage', { used: abnt.used, limit: abnt.limit }) }}</strong>
            </span>
            <span class="credits-item">
              <small>{{ t('creditsSimulationLabel') }}</small>
              <strong>{{ t('creditsUsage', { used: simulation.used, limit: simulation.limit }) }}</strong>
            </span>
            <span class="credits-item">
              <small>{{ t('creditsBalanceLabel') }}</small>
              <strong>{{ t('creditsBalanceCount', { count: balance }) }}</strong>
            </span>
            <span class="credits-price">{{ t('creditsPriceHint', { price }) }}</span>
          </template>
          <span class="credits-actions">
            <button class="link" type="button" :disabled="loading" @click="refresh()">{{ t('creditsRefresh') }}</button>
            <button v-if="!admin" class="button" type="button" :disabled="purchasing" @click="purchase()">
              {{ purchasing ? t('creditsBuying') : t('creditsBuy', { price }) }}
            </button>
          </span>
        </div>
        <p v-if="purchaseError" class="form-error credits-inline-error" role="alert">{{ purchaseError }}</p>
        <p v-if="error" class="sync-error credits-inline-error">
          {{ error }} <button type="button" @click="refresh()">{{ t('retry') }}</button>
        </p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.credits-panel{display:grid;gap:8px}
.credits-bar{margin-bottom:18px;padding:12px 16px;border:1px solid var(--color-border);border-radius:12px;background:var(--color-surface);box-shadow:var(--shadow-card)}
.credits-row{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.credits-badge{flex:none;padding:3px 9px;border-radius:999px;background:var(--color-primary-soft);color:var(--color-primary);font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
.credits-item{display:grid;gap:1px;min-width:0}
.credits-item small,.credits-stat small{color:var(--color-muted);font-size:11px}
.credits-item strong{font-size:13px;font-weight:600}
.credits-price{color:var(--color-muted);font-size:12px}
.credits-actions{display:flex;align-items:center;gap:12px;margin-left:auto;flex-wrap:wrap}
.credits-actions .button{height:34px;padding:0 14px;font-size:12.5px}
.credits-admin-inline{font-size:13px;color:var(--color-primary)}
.credits-card{display:grid;gap:12px;padding:24px}
.credits-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.credits-card-head h2{font-size:17px;font-weight:600}
.credits-card-head .muted{margin:4px 0 0}
.credits-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
.credits-stat{display:grid;gap:4px;padding:12px;border:1px solid var(--color-border);border-radius:10px;background:var(--color-bg)}
.credits-stat strong{font-size:14px;font-weight:600}
.credits-admin{padding:12px 14px;border-radius:10px;background:var(--color-primary-soft);color:var(--color-primary);font-weight:600;font-size:13.5px;margin:0}
.credits-hint{margin:0}
.credits-buy{justify-self:start}
.credits-loading{margin:0}
.credits-inline-error{margin:0}
.credits-notice{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0;padding:10px 12px;border-radius:8px;font-size:13px}
.credits-notice.success{background:var(--color-success-soft);color:var(--color-success)}
.credits-notice.pending{background:var(--color-warning-soft);color:var(--color-warning)}
.muted{color:var(--color-muted);font-size:12px}
@media (max-width: 700px){
  .credits-grid{grid-template-columns:1fr}
  .credits-actions{margin-left:0}
}
</style>

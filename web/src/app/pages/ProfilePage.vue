<script setup lang="ts">
import { computed, ref } from 'vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import CreditsPanel from '../components/CreditsPanel.vue'
import { useGoogleIdentity } from '../composables/useGoogleIdentity'
import { useI18n } from '../composables/useI18n'
import type { AppPage } from '../composables/useNavigation'
import { formatCpf } from '../features/auth/cpf'
import { useAuth } from '../features/auth/useAuth'
import { useGoogleAccount, useProfileUpdate } from '../features/auth/useAuth'

defineEmits<{ navigate: [page: AppPage] }>()

const { t } = useI18n()
const { user } = useAuth()
const firstNameInitial = user.value?.name.charAt(0).toUpperCase() ?? '?'

const name = ref(user.value?.name ?? '')
const { pending, error, saved, updateProfile } = useProfileUpdate()
const submit = () => { void updateProfile(name.value) }

const cpf = computed(() => (user.value?.cpf ? formatCpf(user.value.cpf) : '—'))
const googleStatus = computed(() => {
  if (!user.value?.googleLinked) return t('googleAccountNotLinked')
  if (user.value.googleEmail) return t('googleAccountLinkedEmail', { email: user.value.googleEmail })
  return t('googleAccountLinked')
})

const { pending: googlePending, error: googleError, notice: googleNotice, linkGoogle, unlinkGoogle } = useGoogleAccount()
const googleButton = ref<HTMLElement | null>(null)
const { enabled: googleEnabled, failed: googleFailed } = useGoogleIdentity(googleButton, (idToken) => {
  void linkGoogle(idToken)
})
const confirmUnlink = () => {
  if (typeof window !== 'undefined' && !window.confirm(t('googleUnlinkConfirm'))) return
  void unlinkGoogle()
}
</script>

<template>
  <section class="content">
      <header class="page-header">
        <div><h1>{{ t('profileTitle') }}</h1><p>{{ t('profileSubtitle') }}</p></div>
        <div class="header-actions"><LanguageToggle /><ThemeToggle /></div>
      </header>
      <div class="profile-layout">
        <CreditsPanel variant="card" />
        <article class="card profile-card">
          <div class="profile-hero">
            <span class="avatar-lg">{{ firstNameInitial }}</span>
            <div><strong>{{ user?.name }}</strong><span>{{ user?.email }}</span></div>
          </div>
        </article>
        <form class="card profile-form" @submit.prevent="submit">
          <label class="field">
            <span>{{ t('profileNameLabel') }}</span>
            <input v-model="name" type="text" :placeholder="t('usernamePlaceholder')" minlength="2" required />
          </label>
          <label class="field">
            <span>{{ t('profileEmailLabel') }}</span>
            <input type="email" :value="user?.email" disabled />
          </label>
          <label class="field">
            <span>{{ t('cpfLabel') }}</span>
            <input type="text" :value="cpf" disabled />
          </label>
          <label class="field">
            <span>{{ t('profileIdLabel') }}</span>
            <input type="text" :value="user?.id" disabled />
          </label>
          <p v-if="error" class="form-error">{{ error }}</p>
          <p v-if="saved" class="form-success">{{ t('profileSaveSuccess') }}</p>
          <button class="button" type="submit" :disabled="pending">{{ pending ? t('profileSaving') : t('profileSave') }}</button>
        </form>
        <article class="card profile-google">
          <h2>{{ t('googleAccountTitle') }}</h2>
          <p class="google-status" :class="{ linked: user?.googleLinked }">{{ googleStatus }}</p>
          <p v-if="googleError" class="form-error">{{ googleError }}</p>
          <p v-if="googleNotice" class="form-success">{{ googleNotice }}</p>
          <template v-if="!user?.googleLinked">
            <p class="google-hint">{{ t('googleLinkHint') }}</p>
            <template v-if="googleEnabled">
              <p class="google-action-title">{{ t('googleLinkAction') }}</p>
              <div ref="googleButton" class="google-slot" />
              <p v-if="googleFailed" class="form-hint">{{ t('googleUnavailable') }}</p>
            </template>
            <p v-else class="form-hint">{{ t('googleLinkUnavailable') }}</p>
          </template>
          <template v-else>
            <button class="button secondary" type="button" :disabled="googlePending" @click="confirmUnlink">
              {{ googlePending ? t('googleUnlinking') : t('googleUnlinkAction') }}
            </button>
          </template>
        </article>
      </div>
  </section>
</template>

<style scoped>
.profile-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-width:640px}
.profile-card{padding:0;overflow:hidden}
.profile-hero{display:flex;align-items:center;gap:16px;padding:24px;background:linear-gradient(135deg,color-mix(in srgb,var(--color-primary-soft) 75%,var(--color-surface)),var(--color-surface) 70%)}
.avatar-lg{width:64px;height:64px;border-radius:50%;background:var(--color-primary-soft);color:var(--color-primary);display:grid;place-items:center;font:600 26px var(--font-heading);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--color-primary) 25%,transparent)}
.profile-hero div{display:grid;gap:2px}
.profile-hero strong{font:600 19px var(--font-heading)}
.profile-hero span{color:var(--color-muted);font-size:13px}
.profile-form{display:grid;gap:14px;padding:24px}
.profile-form .button{width:100%;height:42px;font-weight:600}
.form-success{margin:0;padding:10px 12px;border-radius:8px;background:var(--color-success-soft);color:var(--color-success);font-size:13px}
.profile-google{display:grid;gap:12px;padding:24px}
.profile-google h2{font-size:17px;font-weight:600}
.google-status{margin:0;font-size:13px;color:var(--color-muted)}
.google-status.linked{color:var(--color-success);font-weight:600}
.google-hint,.google-action-title,.form-hint{margin:0;font-size:12px;color:var(--color-subtle)}
.google-action-title{font-weight:600;color:var(--color-muted)}
.google-slot{display:flex;align-items:center;justify-content:center;width:100%;min-width:0;max-width:100%;min-height:44px}
.profile-google .button{width:100%;height:42px;font-weight:600}
.field input:disabled{background:var(--color-bg);color:var(--color-muted)}
</style>

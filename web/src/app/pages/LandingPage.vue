<script setup lang="ts">
import { nextTick, ref } from 'vue'
import LanguageToggle from '../components/LanguageToggle.vue'
import ThemeToggle from '../components/ThemeToggle.vue'
import { useGoogleIdentity } from '../composables/useGoogleIdentity'
import { useI18n } from '../composables/useI18n'
import { formatCpf } from '../features/auth/cpf'
import { useAuth } from '../features/auth/useAuth'

const { t } = useI18n()
const { pending, error, emailSent, login, loginWithGoogle, register, registerPending, registerError, registerSuccess } = useAuth()

const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const username = ref('')
const cpf = ref('')
const showPassword = ref(false)
const registerGoogleToken = ref<string | null>(null)
const plansSection = ref<HTMLElement | null>(null)
const formSection = ref<HTMLElement | null>(null)

const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`

const googleButton = ref<HTMLElement | null>(null)
const { enabled: googleEnabled, failed: googleFailed } = useGoogleIdentity(googleButton, (idToken) => {
  void loginWithGoogle(idToken)
})

// No cadastro o Google é opcional: o ID token só é enviado como `tokenGmail` no submit.
const registerGoogleButton = ref<HTMLElement | null>(null)
const { enabled: registerGoogleEnabled, failed: registerGoogleFailed } = useGoogleIdentity(registerGoogleButton, (idToken) => {
  registerGoogleToken.value = idToken
  registerError.value = null
})

const submit = () => {
  if (mode.value === 'login') {
    void login(email.value, password.value)
  } else {
    void register({
      email: email.value,
      username: username.value,
      password: password.value,
      cpf: cpf.value,
      tokenGmail: registerGoogleToken.value ?? undefined
    })
  }
}

const switchMode = (next: 'login' | 'register') => {
  mode.value = next
  // A senha fica em claro ao trocar de aba, e o botão do Google vive no formulário de login.
  showPassword.value = false
  emailSent.value = null
}

const goLogin = () => {
  registerSuccess.value = false
  registerGoogleToken.value = null
  mode.value = 'login'
}

const scrollToPlans = () => {
  plansSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const startFree = () => {
  switchMode('register')
  void nextTick(() => formSection.value?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
</script>

<template>
  <div class="landing">
    <header class="landing-header">
      <div class="brand"><span class="brand-icon"><img :src="asset('graduation-cap.svg')" alt="" /></span><strong>Estudos</strong></div>
      <div class="header-actions">
        <button class="header-plans-link" type="button" @click="scrollToPlans">{{ t('landingNavPlans') }}</button>
        <LanguageToggle /><ThemeToggle />
      </div>
    </header>
    <main class="landing-hero">
      <section class="landing-copy">
        <h1>{{ t('landingTitle') }}</h1>
        <p>{{ t('landingSubtitle') }}</p>
        <ul class="landing-points">
          <li><span>✓</span>{{ t('landingPointTimer') }}</li>
          <li><span>✓</span>{{ t('landingPointNotes') }}</li>
          <li><span>✓</span>{{ t('landingPointTasks') }}</li>
        </ul>
      </section>
      <form v-if="mode === 'login'" ref="formSection" class="card login-card" @submit.prevent="submit">
        <h2>{{ t('loginTitle') }}</h2>
        <p class="login-sub">{{ t('loginSubtitle') }}</p>
        <label class="field">
          <span>{{ t('emailLabel') }}</span>
          <input v-model="email" type="email" autocomplete="email" :placeholder="t('emailPlaceholder')" required />
        </label>
        <label class="field">
          <span>{{ t('passwordLabel') }}</span>
          <div class="password-field">
            <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" placeholder="••••••••" minlength="6" required />
            <button class="password-peek" type="button" :aria-label="showPassword ? t('hidePassword') : t('showPassword')" :title="showPassword ? t('hidePassword') : t('showPassword')" @click="showPassword = !showPassword">
              <svg viewBox="0 0 24 24" aria-hidden="true"><template v-if="showPassword"><path d="M3 3l18 18M10.4 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17.6 17.6 0 0 1-2.6 3.3M6.3 7.6A16.9 16.9 0 0 0 2.5 12S6 18 12 18c1.3 0 2.5-.2 3.6-.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></template><template v-else><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/></template></svg>
            </button>
          </div>
        </label>
        <p class="forgot-link"><a href="/user/reset-password">{{ t('forgotPassword') }}</a></p>
        <p v-if="emailSent" class="form-success">{{ emailSent }}</p>
        <p v-if="error" class="form-error">{{ error }}</p>
        <button class="button" type="submit" :disabled="pending">{{ pending ? t('loggingIn') : t('loginAction') }}</button>
        <template v-if="googleEnabled || googleFailed">
          <div class="or-divider"><span>{{ t('or') }}</span></div>
          <div ref="googleButton" class="google-slot" />
          <p v-if="googleFailed" class="form-hint">{{ t('googleUnavailable') }}</p>
        </template>
        <button class="link-btn" type="button" @click="switchMode('register')">{{ t('needAccount') }} <em>{{ t('goToRegister') }}</em></button>
      </form>
      <div v-else-if="registerSuccess" ref="formSection" class="card login-card">
        <h2>{{ t('registerSuccessTitle') }}</h2>
        <p class="login-sub">{{ t('registerSuccessText') }}</p>
        <button class="button" type="button" @click="goLogin">{{ t('loginNow') }}</button>
      </div>
      <form v-else ref="formSection" class="card login-card" @submit.prevent="submit">
        <h2>{{ t('registerTitle') }}</h2>
        <p class="login-sub">{{ t('registerSubtitle') }}</p>
        <label class="field">
          <span>{{ t('usernameLabel') }}</span>
          <input v-model="username" type="text" autocomplete="username" :placeholder="t('usernamePlaceholder')" minlength="2" required />
        </label>
        <label class="field">
          <span>{{ t('emailLabel') }}</span>
          <input v-model="email" type="email" autocomplete="email" :placeholder="t('emailPlaceholder')" required />
        </label>
        <label class="field">
          <span>{{ t('cpfLabel') }}</span>
          <input
            :value="cpf"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            maxlength="14"
            :placeholder="t('cpfPlaceholder')"
            required
            @input="cpf = formatCpf(($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="field">
          <span>{{ t('passwordLabel') }}</span>
          <div class="password-field">
            <input v-model="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" placeholder="••••••••" minlength="6" required />
            <button class="password-peek" type="button" :aria-label="showPassword ? t('hidePassword') : t('showPassword')" :title="showPassword ? t('hidePassword') : t('showPassword')" @click="showPassword = !showPassword">
              <svg viewBox="0 0 24 24" aria-hidden="true"><template v-if="showPassword"><path d="M3 3l18 18M10.4 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17.6 17.6 0 0 1-2.6 3.3M6.3 7.6A16.9 16.9 0 0 0 2.5 12S6 18 12 18c1.3 0 2.5-.2 3.6-.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></template><template v-else><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3.2"/></template></svg>
            </button>
          </div>
        </label>
        <template v-if="registerGoogleEnabled || registerGoogleFailed">
          <div class="or-divider"><span>{{ t('or') }}</span></div>
          <p class="google-link-label">{{ t('registerGoogleLinkLabel') }}</p>
          <template v-if="registerGoogleToken">
            <p class="form-success">{{ t('registerGoogleLinked') }}</p>
            <button class="link-btn" type="button" @click="registerGoogleToken = null">{{ t('registerGoogleRemove') }}</button>
          </template>
          <div v-else ref="registerGoogleButton" class="google-slot" />
          <p v-if="registerGoogleFailed" class="form-hint">{{ t('googleUnavailable') }}</p>
        </template>
        <p v-if="registerError" class="form-error">{{ registerError }}</p>
        <button class="button" type="submit" :disabled="registerPending">{{ registerPending ? t('registering') : t('registerAction') }}</button>
        <button class="link-btn" type="button" @click="switchMode('login')">{{ t('alreadyHaveAccount') }} <em>{{ t('goToLogin') }}</em></button>
      </form>
    </main>

    <section ref="plansSection" class="landing-plans" aria-labelledby="landing-plans-title">
      <div class="landing-plans-head">
        <p class="landing-plans-eyebrow">{{ t('landingNavPlans') }}</p>
        <h2 id="landing-plans-title">{{ t('landingPlansTitle') }}</h2>
        <p class="landing-plans-desc">{{ t('landingPlansDescription') }}</p>
      </div>

      <div class="landing-plan-grid">
        <article class="card landing-plan-card">
          <div class="landing-plan-head">
            <h3>{{ t('landingPlanFreeName') }}</h3>
            <span class="landing-plan-badge">{{ t('landingPlanFreeBadge') }}</span>
          </div>
          <p class="landing-plan-price">
            <strong>{{ t('landingPlanFreePrice') }}</strong>
            <span>{{ t('landingPlanFreePricePeriod') }}</span>
          </p>
          <p class="landing-plan-text">{{ t('landingPlanFreeDescription') }}</p>
          <ul class="landing-plan-list">
            <li><span>✓</span>{{ t('landingPlanFreeFeature1') }}</li>
            <li><span>✓</span>{{ t('landingPlanFreeFeature2') }}</li>
            <li><span>✓</span>{{ t('landingPlanFreeFeature3') }}</li>
          </ul>
          <button class="button secondary landing-plan-cta" type="button" @click="startFree">{{ t('landingPlanFreeCta') }}</button>
        </article>

        <article class="card landing-plan-card landing-plan-card--highlight">
          <div class="landing-plan-head">
            <h3>{{ t('landingPlanCreditsName') }}</h3>
            <span class="landing-plan-badge landing-plan-badge--primary">{{ t('landingPlanCreditsBadge') }}</span>
          </div>
          <p class="landing-plan-price">
            <strong>{{ t('landingPlanCreditsPrice') }}</strong>
            <span>{{ t('landingPlanCreditsPricePeriod') }}</span>
          </p>
          <p class="landing-plan-text">{{ t('landingPlanCreditsDescription') }}</p>
          <ul class="landing-plan-list">
            <li><span>✓</span>{{ t('landingPlanCreditsFeature1') }}</li>
            <li><span>✓</span>{{ t('landingPlanCreditsFeature2') }}</li>
            <li><span>✓</span>{{ t('landingPlanCreditsFeature3') }}</li>
            <li><span>✓</span>{{ t('landingPlanCreditsFeature4') }}</li>
          </ul>
          <button class="button landing-plan-cta" type="button" @click="startFree">{{ t('landingPlanCreditsCta') }}</button>
        </article>
      </div>

      <p class="landing-plans-note">{{ t('landingPlansNote') }}</p>
    </section>

    <footer class="landing-footer">
      <span>Estudos © {{ new Date().getFullYear() }} · Desenvolvido por EHS Solutions</span>
      <a href="/app/privacidade/">{{ t('privacyPolicy') }}</a>
    </footer>
  </div>
</template>

<style scoped>
.link-btn{border:0;background:transparent;color:var(--color-muted);font-size:13px;margin-top:4px;cursor:pointer}.link-btn em{font-style:normal;color:var(--color-primary);font-weight:600}
/* O botão do Google é um iframe: o slot reserva a altura para a página não pular quando ele
   carrega, e centraliza o iframe que o Google injeta. */
.google-slot{display:grid;place-items:center;min-height:44px}
.google-link-label{margin:0;font-size:12px;font-weight:600;color:var(--color-muted);text-align:center}
.or-divider{display:flex;align-items:center;gap:12px;color:var(--color-subtle);font-size:12px}
.or-divider:before,.or-divider:after{content:'';flex:1;height:1px;background:var(--color-border)}
.form-hint{margin:0;font-size:12px;color:var(--color-subtle);text-align:center}
.forgot-link{margin:-4px 0 0;text-align:right;font-size:12px}
.forgot-link a{color:var(--color-primary);font-weight:600}
.landing-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:18px 24px 26px;font-size:12px;color:var(--color-muted);border-top:1px solid var(--color-border)}
.landing-footer a{color:var(--color-primary);font-weight:600}
.header-plans-link{height:36px;padding:0 10px;border:0;border-radius:10px;background:transparent;color:var(--color-muted);font:600 13px var(--font-body);cursor:pointer;transition:background .15s,color .15s}
.header-plans-link:hover{color:var(--color-primary);background:var(--color-primary-soft)}
.landing-plans{flex:none;max-width:1120px;width:100%;margin:0 auto;padding:12px 32px 56px;scroll-margin-top:16px}
.landing-plans-head{max-width:660px}
.landing-plans-eyebrow{margin:0 0 8px;color:var(--color-primary);font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
.landing-plans-head h2{margin:0;font:600 34px/1.12 var(--font-heading);letter-spacing:-.018em}
.landing-plans-desc{margin:12px 0 0;color:var(--color-muted);font-size:15px;line-height:1.6}
.landing-plan-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px;margin-top:28px}
.landing-plan-card{display:flex;flex-direction:column;padding:28px}
.landing-plan-card--highlight{border-color:color-mix(in srgb,var(--color-primary) 45%,var(--color-border));background:linear-gradient(160deg,color-mix(in srgb,var(--color-primary-soft) 55%,var(--color-surface)),var(--color-surface) 72%)}
.landing-plan-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.landing-plan-head h3{margin:0;font:600 22px/1.2 var(--font-heading);letter-spacing:-.01em}
.landing-plan-badge{display:inline-flex;align-items:center;height:24px;padding:0 10px;border:1px solid var(--color-border);border-radius:999px;background:var(--color-bg);color:var(--color-muted);font-size:11px;font-weight:700;letter-spacing:.02em}
.landing-plan-badge--primary{border-color:transparent;background:var(--color-primary-soft);color:var(--color-primary)}
.landing-plan-price{display:flex;align-items:baseline;gap:4px;margin:18px 0 0}
.landing-plan-price strong{font:600 38px/1 var(--font-heading);letter-spacing:-.02em}
.landing-plan-price span{color:var(--color-muted);font-size:13px;font-weight:500}
.landing-plan-text{margin:10px 0 0;color:var(--color-muted);font-size:14px;line-height:1.55}
.landing-plan-list{display:grid;gap:10px;margin:20px 0 0;padding:0;list-style:none;color:var(--color-muted);font-size:14px}
.landing-plan-list li{display:flex;align-items:flex-start;gap:10px;line-height:1.45}
.landing-plan-list span{display:grid;place-items:center;width:20px;height:20px;flex:none;margin-top:1px;border-radius:50%;background:var(--color-success-soft);color:var(--color-success);font-size:11px;font-weight:700}
.landing-plan-cta{margin:24px 0 0;width:fit-content;min-height:42px}
.landing-plans-note{max-width:760px;margin:20px 0 0;color:var(--color-muted);font-size:13px;line-height:1.6}
@media(max-width:860px){.landing-plans{padding:8px 24px 48px}.landing-plan-grid{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){.landing-plans{padding:4px 18px 40px}.landing-plans-head h2{font-size:29px}.landing-plan-card{padding:22px}.landing-plan-cta{width:100%}.header-plans-link{padding:0 6px}}
@media(max-width:600px){.landing-footer{flex-wrap:wrap;justify-content:center;text-align:center;padding:16px 18px 24px}}
</style>

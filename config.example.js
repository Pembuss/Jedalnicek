/* Nastavenia servera. Nechajte prázdne, ak appku používate len lokálne.
   Hodnoty nájdete v Supabase → Project Settings → API. Súkromný kľúč (service_role) sem NIKDY nevkladajte. */
window.PEZE_CFG = {
  url: '',    // napr. 'https://abcdxyz.supabase.co'
  anon: '',   // verejný (anon / publishable) kľúč
  vapid: ''   // verejný VAPID kľúč pre push (npx web-push generate-vapid-keys)
};

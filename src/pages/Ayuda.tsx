import {
  BookOpen,
  CircleHelp,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Card, CardHead } from "../ui/primitives";
import { ViewHead } from "@/components/ui/fy";

interface QuickStep {
  title: string;
  text: string;
  page?: string;
  cta?: string;
}

const QUICK_START: QuickStep[] = [
  {
    title: "Anota lo que ganas",
    text: "Entra a Presupuesto y escribe tu salario (o tu ingreso promedio si trabajas por tu cuenta). Si cobras cada quince días, elige la frecuencia de cobro.",
    page: "presupuesto",
    cta: "Ir a Presupuesto",
  },
  {
    title: "Anota tus gastos fijos",
    text: "En la misma pantalla agrega tus esenciales (alquiler, comida, servicios), lo que apartas para ahorrar y tus lujos. Escribe los montos en guaraníes, por ejemplo 2.000.000.",
  },
  {
    title: "Registra lo que gastas de verdad",
    text: "Cada vez que pagues algo, anótalo en Gastos con su monto, el rubro y la fecha. Así verás si te pasaste o si te sobra.",
    page: "gastos",
    cta: "Ir a Gastos",
  },
  {
    title: "Revisa tu Resumen",
    text: "El Resumen te dice cuánto te queda libre este mes, cómo van tus deudas, tu colchón de emergencia y cuál es tu siguiente paso.",
    page: "resumen",
    cta: "Ver Resumen",
  },
];

const GUIDE: { icon: LucideIcon; title: string; intro: string; steps: string[]; tip?: string }[] = [
  {
    icon: LayoutDashboard,
    title: "Resumen",
    intro: "Es la pantalla principal: te muestra tu foto financiera de un vistazo.",
    steps: [
      "Ingresos netos: lo que entra en el periodo (mes o quincena) después de impuestos.",
      "Total asignado y Balance: cuánto ya repartiste y cuánto te queda libre.",
      "Gastado en el mes: lo que anotaste en Gastos frente a lo que presupuestaste.",
      "Deudas: saldo de cada tarjeta o préstamo y cuánto falta para pagarla.",
      "Colchón de emergencia: cuántos meses de gastos fijos cubre tu dinero ahorrado. Lo ideal es entre 3 y 6 meses.",
      "Guía 50/30/20: compara tus necesidades, gustos y ahorro con la regla 50 %, 30 % y 20 %.",
    ],
    tip: "Si no sabes qué hacer, mira la tarjeta «Siguiente paso»: te sugiere la acción más útil según tus datos.",
  },
  {
    icon: Wallet,
    title: "Presupuesto",
    intro: "Aquí armas tu plan: cuánto entra y a dónde va.",
    steps: [
      "Escribe tu salario o base fija, los extras y los impuestos o descuentos.",
      "Elige cómo recibes tus ingresos: Asalariado, Independiente o Mixto. Si eres independiente, anota cada ingreso variable cuando lo recibas.",
      "Agrega rubros en Esenciales (lo que no puedes dejar de pagar), Ahorro del mes y Lujos (lo que disfrutas con límite).",
      "Usa el botón «Añadir rubro», escribe el nombre y el monto mensual.",
      "Arriba puedes cambiar entre vista Mensual y Quincenal. Todos los montos están en guaraníes (Gs).",
    ],
    tip: "Los rubros son plantillas mensuales: puedes cambiarlos cuando quieras y el Resumen se recalcula solo.",
  },
  {
    icon: Receipt,
    title: "Gastos",
    intro: "Sirve para comparar lo que presupuestaste con lo que gastas en la vida real.",
    steps: [
      "En «Monto» escribe lo que pagaste. Puedes usar el símbolo de tu moneda como referencia.",
      "Elige el Rubro al que corresponde (por ejemplo, Comida o Transporte). Si no sabes, deja «Sin rubro».",
      "Revisa la fecha (no puede ser futura) y agrega una nota si quieres, por ejemplo «Supermercado».",
      "Pulsa «Anotar gasto». El gasto aparece abajo y se descuenta del rubro correspondiente.",
      "Con las flechas de arriba cambias de mes para ver tus gastos anteriores.",
    ],
    tip: "Si un rubro se pone en rojo, significa que ya gastaste más de lo presupuestado en ese mes.",
  },
  {
    icon: CreditCard,
    title: "Deudas y tarjetas",
    intro: "Registra tus préstamos y tarjetas de crédito para saber cuánto debes y cuándo terminas de pagar.",
    steps: [
      "Pulsa «Añadir préstamo o deuda» para un préstamo, o «Añadir tarjeta de crédito» para una tarjeta.",
      "Escribe lo que debes hoy, lo que pagas al mes y el interés anual. El tiempo estimado para saldarla se calcula solo.",
      "En tarjetas puedes anotar el saldo en guaraníes, el límite de crédito y los días de corte y pago.",
      "Si pagas la tarjeta de contado cada mes, marca «La pago de contado cada mes» para no sumar una cuota doble.",
      "Cuando hagas un pago, pulsa «Registrar pago»: se calculan los intereses del mes y cuánto baja tu saldo.",
    ],
    tip: "La etiqueta «Pagar primero» marca la deuda con la tasa de interés más alta: conviene atacarla antes.",
  },
  {
    icon: PiggyBank,
    title: "Dinero y ahorros",
    intro: "Anota lo que tienes hoy y lo que quieres juntar.",
    steps: [
      "Agrega tus cuentas con «Añadir dinero disponible» (efectivo, cuenta del día a día) o «Añadir cuenta de ahorro».",
      "Escribe el monto en guaraníes. Solo el dinero marcado como Ahorro cuenta para el colchón de emergencia.",
      "Crea tus metas en «Metas de ahorro»: escribe cuánto quieres juntar y para cuándo. La app te dice cuánto apartar al mes.",
      "Cuando ahorres, pulsa «Sumar un abono» en la meta para actualizar lo ahorrado.",
      "En «Bienes e inversiones» puedes anotar propiedades, vehículos o inversiones para calcular tu patrimonio neto.",
    ],
    tip: "Patrimonio neto = todo lo que tienes (dinero, bienes) menos todo lo que debes.",
  },
  {
    icon: UserRound,
    title: "Perfil y respaldo",
    intro: "Aquí ajustas tus datos personales, la apariencia y el respaldo.",
    steps: [
      "La app trabaja en guaraníes paraguayos (Gs): todos los montos se muestran como Gs. 1.234.567, sin dólares ni tipo de cambio.",
      "En Apariencia puedes cambiar entre tema automático, claro u oscuro y elegir tu color de acento entre 12 opciones. El color se guarda en tu cuenta y te sigue en cualquier dispositivo.",
      "En «Respaldo de tus datos» puedes descargar una copia en JSON o importar un respaldo anterior.",
      "En «Tu cuenta» ves tu correo, tu rol y el botón para cerrar sesión.",
    ],
    tip: "Escribe los montos en guaraníes, sin puntos ni símbolos: por ejemplo, para dos millones escribe 2000000 y la app lo mostrará como Gs. 2.000.000.",
  },
  {
    icon: Smartphone,
    title: "Instalar la app en tu dispositivo",
    intro: "Puedes usar Finanzas como una app instalada, sin abrir el navegador, en celular o computadora.",
    steps: [
      "En Android (Chrome o Edge): toca «Instalar app» (arriba o en Perfil) o abre el menú ⋮ del navegador y elige «Instalar app» o «Añadir a pantalla de inicio».",
      "En iPhone o iPad (Safari): toca el botón Compartir (cuadro con la flecha hacia arriba), elige «Añadir a pantalla de inicio» y toca «Añadir».",
      "En Windows, macOS, Linux o ChromeOS (Chrome o Edge): pulsa el icono de instalar en la barra de direcciones o el botón «Instalar app». En Safari de macOS: Archivo → «Añadir a la barra de apps».",
      "Cuando ya está instalada, se abre en su propia ventana y aparece en tu pantalla de inicio o menú de aplicaciones. El botón «Instalar app» desaparece.",
    ],
    tip: "La app guarda una copia de lo esencial para que puedas abrirla aunque falle el internet; para guardar cambios igual necesitas conexión.",
  },
  {
    icon: Sparkles,
    title: "Opciones avanzadas: conectar con una IA (MCP)",
    intro: "Permite que una inteligencia artificial consulte tu presupuesto o anote gastos por ti.",
    steps: [
      "Esta opción requiere que un administrador apruebe tus opciones avanzadas. Si aún no las tienes, en Perfil verás el aviso «pendientes de aprobación».",
      "Cuando te aprueben, entra a Perfil → Opciones avanzadas y pulsa «Crear token». Ponle un nombre, por ejemplo «Claude».",
      "Copia el token en ese momento: por seguridad no se vuelve a mostrar.",
      "En tu cliente de IA configura la URL que aparece en la tarjeta y el encabezado Authorization: Bearer <tu token>.",
      "Si un token se filtra o ya no lo usas, pulsa el basurero para revocarlo. Puedes tener hasta 5 tokens activos.",
    ],
    tip: "Un usuario con rol «Solo lectura» no puede crear tokens de escritura.",
  },
  {
    icon: ShieldCheck,
    title: "Cuenta, roles y seguridad",
    intro: "Todo lo que necesitas saber para entrar y cuidar tu cuenta.",
    steps: [
      "Puedes crear tu cuenta con correo y contraseña, o entrar con Google si la instalación lo tiene activado.",
      "La contraseña debe tener al menos 8 caracteres. Mientras la escribes, pulsa el icono del ojo para mostrarla u ocultarla.",
      "Antes de entrar o registrarte verás un «Código de seguridad anti-bots»: resuelve la operación y escribe el resultado. Por ejemplo, si dice 2 + 8, escribe 10.",
      "Si el código no coincide o expira, se genera uno nuevo automáticamente. También puedes pedir otro con el botón de recargar.",
      "El primer usuario registrado es Administrador. Los demás empiezan como Editores.",
      "Roles: Administrador (gestiona usuarios, roles y aprobaciones), Editor (usa y edita su presupuesto) y Solo lectura (consulta sin modificar).",
    ],
    tip: "Si compartes la computadora, cierra sesión al terminar desde Perfil → Tu cuenta → Cerrar sesión.",
  },
  {
    icon: Users,
    title: "Usuarios (solo administradores)",
    intro: "El administrador ve esta sección en el menú para gestionar a las personas registradas.",
    steps: [
      "En el menú lateral entra a «Usuarios». Verás la lista de personas con su correo, rol y estado.",
      "Cambia el Rol de una persona en el selector: Administrador, Editor o Solo lectura.",
      "Marca «Opciones avanzadas» para aprobar el acceso a MCP/IA y la creación de tokens.",
      "Usa «Suspender cuenta» para bloquear el acceso de inmediato; puedes reactivarla después.",
      "El sistema no permite quedarte sin ningún administrador activo.",
    ],
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: "¿La app es gratis?",
    a: "Sí. Es un proyecto open source: puedes usarlo en local o desplegarlo en tu propia cuenta de Cloudflare.",
  },
  {
    q: "¿Dónde se guardan mis datos?",
    a: "En la base de datos de la instalación (Cloudflare D1). Cada usuario tiene su propio presupuesto, separado de los demás.",
  },
  {
    q: "¿En qué moneda trabaja la app?",
    a: "Solo en guaraníes paraguayos (Gs). Todos los montos se muestran como Gs. 1.234.567, sin dólares ni tipo de cambio.",
  },
  {
    q: "¿Por qué me pide un código de seguridad?",
    a: "Para evitar que programas automáticos (bots) creen cuentas o intenten adivinar contraseñas. Es una operación matemática simple, como 2 + 8 = 10.",
  },
  {
    q: "No veo la opción de conectar con una IA (MCP), ¿por qué?",
    a: "Porque las opciones avanzadas necesitan la aprobación de un administrador. Pídele que marque «Opciones avanzadas» en la sección Usuarios.",
  },
  {
    q: "¿Cómo escribo los montos?",
    a: "Escríbelos en guaraníes, sin símbolos: por ejemplo, 2000000 se muestra como Gs. 2.000.000. Puedes usar el punto para separar miles si te resulta más cómodo.",
  },
  {
    q: "¿Cómo hago una copia de seguridad?",
    a: "En Perfil → Respaldo de tus datos pulsa «Descargar respaldo (JSON)». Para recuperarla, usa «Importar respaldo»; esto reemplaza tus datos actuales.",
  },
  {
    q: "¿Puedo usar la app desde el celular?",
    a: "Sí. La interfaz se adapta a pantallas pequeñas y además puedes instalarla como app: en Android desde el botón «Instalar app» y en iPhone/iPad desde Compartir → «Añadir a pantalla de inicio».",
  },
  {
    q: "¿Cómo la instalo como app en mi computadora?",
    a: "En Chrome o Edge pulsa el icono de instalar en la barra de direcciones o el botón «Instalar app». Se abrirá en su propia ventana y aparecerá en tu menú de aplicaciones.",
  },
  {
    q: "¿Qué significa la raya en la barra de gastos?",
    a: "Marca cuánto del mes ya pasó. Si la barra de gasto la supera, vas gastando más rápido de lo que avanza el mes.",
  },
  {
    q: "¿Cómo distingo lo que es mío de lo que debo?",
    a: "En Resumen ves «Patrimonio neto»: es todo lo que tienes (dinero actual y bienes) menos todas tus deudas.",
  },
];

export function Ayuda({ go }: { go: (p: string) => void }) {
  return (
    <div className="space-y-4">
      <ViewHead title="Ayuda" sub="Manual de usuario fácil: aprende a usar Finanzas paso a paso." id="fy-h-ayuda" />

      <Card>
        <CardHead title="Empieza en 4 pasos" hint="Si es tu primera vez, haz esto en orden. Te toma menos de 10 minutos." />
        <ol className="grid gap-2.5 sm:grid-cols-2">
          {QUICK_START.map((s, i) => (
            <li key={s.title} className="flex flex-col rounded-2xl bg-muted p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-[var(--fy-700)] text-[13px] font-semibold text-[var(--fy-ontint)]">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] leading-snug font-medium">{s.title}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{s.text}</p>
                </div>
              </div>
              {s.page && s.cta ? (
                <button
                  type="button"
                  onClick={() => go(s.page!)}
                  className="fy-focus mt-3 inline-flex h-10 items-center justify-center self-start rounded-full border-[1.5px] border-border px-4 text-sm font-medium transition-colors hover:bg-[var(--fy-soft)]"
                >
                  {s.cta}
                </button>
              ) : null}
            </li>
          ))}
        </ol>
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--fy-soft)] px-3 py-2 text-xs text-[var(--fy-text)]">
          <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            ¿Vas justo de tiempo? Con solo anotar tu ingreso y tus gastos fijos ya puedes ver tu balance en el Resumen. Lo demás lo puedes agregar después.
          </span>
        </p>
      </Card>

      <Card>
        <CardHead title="Guía por pantalla" hint="Qué hace cada sección y cómo usarla, explicado simple." />
        <div className="space-y-3">
          {GUIDE.map((g) => {
            const Icon = g.icon;
            return (
              <details key={g.title} className="group rounded-2xl bg-muted px-3.5 py-1 open:pb-3.5">
                <summary className="fy-focus flex min-h-12 cursor-pointer list-none items-center gap-2.5 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                  <span className="grid h-8 w-8 flex-none place-items-center rounded-[10px] bg-card text-[var(--fy-mark)] shadow-[inset_0_0_0_1px_var(--border)]">
                    <Icon className="h-4 w-4" strokeWidth={1.9} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">{g.title}</span>
                  <span aria-hidden className="text-xs text-muted-foreground transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <p className="mb-2 text-sm text-muted-foreground">{g.intro}</p>
                <ol className="space-y-2">
                  {g.steps.map((s, i) => (
                    <li key={i} className="flex gap-2.5 text-sm leading-relaxed">
                      <span className="num mt-0.5 grid h-5 w-5 flex-none place-items-center rounded-full bg-card text-[11px] font-semibold text-[var(--fy-text)] shadow-[inset_0_0_0_1px_var(--border)]">
                        {i + 1}
                      </span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
                {g.tip ? (
                  <p className="mt-3 rounded-xl bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]">
                    <strong className="font-medium text-foreground">Consejo:</strong> {g.tip}
                  </p>
                ) : null}
              </details>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHead title="Preguntas frecuentes" hint="Las dudas más comunes, con respuestas cortas." />
        <div className="space-y-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl bg-muted px-3.5 py-1 open:pb-3">
              <summary className="fy-focus flex min-h-11 cursor-pointer list-none items-center gap-2.5 text-sm font-medium [&::-webkit-details-marker]:hidden">
                <CircleHelp className="h-4 w-4 flex-none text-[var(--fy-mark)]" strokeWidth={1.9} aria-hidden />
                <span className="min-w-0 flex-1">{f.q}</span>
                <span aria-hidden className="text-xs text-muted-foreground transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>
              <p className="pl-6 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </Card>

      <Card>
        <CardHead title="Atajos que te facilitan la vida" />
        <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <li>
            <strong className="font-medium text-foreground">Barra superior:</strong> cambia entre vista Mensual y Quincenal. El indicador Gs recuerda que
            todos los montos están en guaraníes.
          </li>
          <li>
            <strong className="font-medium text-foreground">Botón del tema (sol/luna):</strong> alterna entre tema automático, claro y oscuro.
          </li>
          <li>
            <strong className="font-medium text-foreground">En el celular:</strong> usa la barra de abajo; el botón «Más» muestra Perfil, Ayuda y las demás
            secciones.
          </li>
          <li>
            <strong className="font-medium text-foreground">Guardado automático:</strong> tus cambios se guardan solos. Arriba a la derecha verás «Guardando…» y
            luego «Guardado».
          </li>
          <li>
            <strong className="font-medium text-foreground">Si te equivocas:</strong> puedes borrar un gasto, un pago o un rubro con el botón del basurero; el
            resto de los cálculos se actualiza al instante.
          </li>
        </ul>
      </Card>
    </div>
  );
}

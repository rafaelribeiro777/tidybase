// Suggested onboarding course templates. These are SUGGESTIONS ONLY: nothing here is active in a
// company until an Owner/Manager clicks "Use this template", which copies it into the company as an
// ordinary course they can edit, replace or delete. Templates are never assigned automatically.
import type { Locale } from "@/lib/i18n/config";

export const TEMPLATE_KEYS = ["INTRO", "STANDARDS", "SAFETY", "BATH_KITCHEN", "SECURITY", "INSPECTION", "CONDUCT"] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

type Template = { title: string; description: string; minutes: number; sections: { title: string; body: string }[] };

const en: Record<TemplateKey, Template> = {
  INTRO: {
    title: "Company Introduction",
    description: "Who we are, how we work and who to contact.",
    minutes: 15,
    sections: [
      { title: "Welcome", body: "Welcome to the team! Replace this text with your company's story, mission and what makes your service different." },
      { title: "How a working day looks", body: "- Check your jobs in the app the evening before.\n- Arrive on time and start the job stopwatch.\n- Follow the job checklist and take before/after photos.\n- Finish the job in the app when the checklist is complete." },
      { title: "Who to contact", body: "Write to management in the app's Messages for questions about schedules, pay or customers. Add your office phone number and emergency contact here." },
    ],
  },
  STANDARDS: {
    title: "Company Cleaning Standards",
    description: "What a finished room looks like at our company.",
    minutes: 20,
    sections: [
      { title: "Top to bottom, dry to wet", body: "Dust high surfaces first, then work down. Dry dusting and vacuuming come before wet cleaning and mopping." },
      { title: "Room by room", body: "- Kitchen: counters, sink, appliance fronts, cabinet doors.\n- Bathrooms: toilet, shower/tub, sink, mirror, fixtures.\n- Bedrooms & living areas: dust, vacuum, mop, tidy.\nCustomize this list with your own standards." },
      { title: "Finishing touches", body: "Straighten pillows and towels, empty trash and replace liners, and leave every room the way you'd want to find it." },
    ],
  },
  SAFETY: {
    title: "Chemical and Equipment Safety",
    description: "Using products and equipment safely.",
    minutes: 20,
    sections: [
      { title: "Never mix chemicals", body: "Never mix bleach with ammonia or acids (e.g. some toilet bowl cleaners). Use one product at a time and rinse between products." },
      { title: "Protective equipment", body: "Wear gloves for all chemicals. Use eye protection for sprays above shoulder height. Keep the area ventilated." },
      { title: "Equipment", body: "Check vacuum cords and plugs before use. Use a step stool, never furniture, to reach high places. Report damaged equipment to your supervisor. Add links to your product safety data sheets here." },
    ],
  },
  BATH_KITCHEN: {
    title: "Bathroom and Kitchen Cleaning Procedures",
    description: "Step-by-step procedures for the two most important rooms.",
    minutes: 25,
    sections: [
      { title: "Bathroom", body: "1. Apply cleaner to toilet, tub and shower and let it sit.\n2. Dust and clean mirror and fixtures.\n3. Scrub tub/shower, then sink, then toilet (inside last).\n4. Mop the floor, working toward the door." },
      { title: "Kitchen", body: "1. Clear and wipe counters and backsplash.\n2. Clean appliance fronts and handles.\n3. Clean the sink and faucet last.\n4. Sweep and mop the floor." },
      { title: "Separate cloths", body: "Use separate, color-coded cloths for bathrooms and kitchens. Never use a bathroom cloth in the kitchen." },
    ],
  },
  SECURITY: {
    title: "Customer Property Security",
    description: "Keys, codes, alarms and respecting customers' homes.",
    minutes: 15,
    sections: [
      { title: "Access instructions are confidential", body: "Home access instructions (keys, lockbox, gate and alarm codes) are shown on your job only while it's scheduled. Never write them down, photograph them or share them." },
      { title: "Entering and leaving", body: "Follow the customer's instructions exactly. Lock doors and re-arm alarms when you leave. Return keys to where you found them." },
      { title: "Respect the home", body: "Don't open private drawers or use the customer's belongings. Report any damage or anything unusual to your supervisor right away." },
    ],
  },
  INSPECTION: {
    title: "Final Cleaning Inspection Standards",
    description: "The walk-through before marking a job complete.",
    minutes: 10,
    sections: [
      { title: "Walk-through", body: "Before finishing, walk through every room against the job checklist. Look at mirrors and stainless steel in good light." },
      { title: "Photos", body: "Take 'after' photos of the kitchen and bathrooms. If something couldn't be done, take an 'issue' photo and explain in a message." },
      { title: "Sign-off", body: "Only mark the job complete when the checklist is done. Your supervisor may re-check a room before leaving." },
    ],
  },
  CONDUCT: {
    title: "Customer Service and Professional Conduct",
    description: "How we treat customers and represent the company.",
    minutes: 15,
    sections: [
      { title: "First impressions", body: "Arrive on time, in uniform, and greet the customer politely. If you're running late, tell your supervisor right away." },
      { title: "Communication", body: "Be friendly and brief. If a customer asks for extra work or a change, pass it to your supervisor or management instead of agreeing on prices yourself." },
      { title: "Privacy", body: "Never share customer information, photos of their home, or details about other customers. Keep your phone use to work tasks." },
    ],
  },
};

const es: Record<TemplateKey, Template> = {
  INTRO: {
    title: "Presentación de la empresa",
    description: "Quiénes somos, cómo trabajamos y a quién contactar.",
    minutes: 15,
    sections: [
      { title: "Bienvenida", body: "¡Bienvenido al equipo! Reemplaza este texto con la historia, la misión y lo que hace diferente a tu empresa." },
      { title: "Cómo es un día de trabajo", body: "- Revisa tus trabajos en la app la noche anterior.\n- Llega a tiempo e inicia el cronómetro del trabajo.\n- Sigue la lista de tareas y toma fotos de antes y después.\n- Finaliza el trabajo en la app cuando la lista esté completa." },
      { title: "A quién contactar", body: "Escribe a la gerencia en Mensajes de la app para dudas sobre horarios, pagos o clientes. Agrega aquí el teléfono de la oficina y un contacto de emergencia." },
    ],
  },
  STANDARDS: {
    title: "Estándares de limpieza de la empresa",
    description: "Cómo se ve una habitación terminada en nuestra empresa.",
    minutes: 20,
    sections: [
      { title: "De arriba abajo, de seco a húmedo", body: "Quita el polvo de las superficies altas primero y luego baja. Desempolvar y aspirar va antes de limpiar con agua y trapear." },
      { title: "Habitación por habitación", body: "- Cocina: encimeras, fregadero, frentes de electrodomésticos, puertas de gabinetes.\n- Baños: inodoro, ducha/bañera, lavamanos, espejo, grifería.\n- Dormitorios y salas: polvo, aspirar, trapear, ordenar.\nAdapta esta lista a tus propios estándares." },
      { title: "Toques finales", body: "Acomoda cojines y toallas, vacía la basura y cambia las bolsas, y deja cada habitación como te gustaría encontrarla." },
    ],
  },
  SAFETY: {
    title: "Seguridad con químicos y equipos",
    description: "Uso seguro de productos y equipos.",
    minutes: 20,
    sections: [
      { title: "Nunca mezcles químicos", body: "Nunca mezcles cloro con amoníaco o ácidos (por ejemplo, algunos limpiadores de inodoro). Usa un producto a la vez y enjuaga entre productos." },
      { title: "Equipo de protección", body: "Usa guantes con todos los químicos. Usa protección para los ojos al rociar por encima de los hombros. Mantén el área ventilada." },
      { title: "Equipos", body: "Revisa cables y enchufes de la aspiradora antes de usarla. Usa un banquito, nunca muebles, para alcanzar lugares altos. Informa a tu supervisor de equipos dañados. Agrega aquí enlaces a las fichas de seguridad de tus productos." },
    ],
  },
  BATH_KITCHEN: {
    title: "Procedimientos de limpieza de baño y cocina",
    description: "Procedimientos paso a paso para las dos áreas más importantes.",
    minutes: 25,
    sections: [
      { title: "Baño", body: "1. Aplica limpiador en inodoro, bañera y ducha y déjalo actuar.\n2. Quita el polvo y limpia espejo y grifería.\n3. Friega bañera/ducha, luego lavamanos, luego inodoro (el interior al final).\n4. Trapea el piso avanzando hacia la puerta." },
      { title: "Cocina", body: "1. Despeja y limpia encimeras y salpicadero.\n2. Limpia frentes y manijas de electrodomésticos.\n3. Limpia el fregadero y el grifo al final.\n4. Barre y trapea el piso." },
      { title: "Paños separados", body: "Usa paños separados y de colores distintos para baños y cocinas. Nunca uses un paño del baño en la cocina." },
    ],
  },
  SECURITY: {
    title: "Seguridad de la propiedad del cliente",
    description: "Llaves, códigos, alarmas y respeto por la casa del cliente.",
    minutes: 15,
    sections: [
      { title: "Las instrucciones de acceso son confidenciales", body: "Las instrucciones de acceso (llaves, caja de llaves, códigos de portón y alarma) se muestran en tu trabajo solo mientras está programado. Nunca las anotes, fotografíes ni compartas." },
      { title: "Al entrar y salir", body: "Sigue exactamente las instrucciones del cliente. Cierra con llave y vuelve a activar la alarma al salir. Deja las llaves donde las encontraste." },
      { title: "Respeta la casa", body: "No abras cajones privados ni uses las pertenencias del cliente. Informa de inmediato a tu supervisor cualquier daño o algo inusual." },
    ],
  },
  INSPECTION: {
    title: "Estándares de inspección final",
    description: "El recorrido final antes de marcar un trabajo como completado.",
    minutes: 10,
    sections: [
      { title: "Recorrido", body: "Antes de terminar, recorre cada habitación con la lista de tareas. Revisa espejos y acero inoxidable con buena luz." },
      { title: "Fotos", body: "Toma fotos de 'después' de la cocina y los baños. Si algo no se pudo hacer, toma una foto de 'problema' y explícalo en un mensaje." },
      { title: "Cierre", body: "Marca el trabajo como completado solo cuando la lista esté terminada. Tu supervisor puede revisar una habitación antes de salir." },
    ],
  },
  CONDUCT: {
    title: "Atención al cliente y conducta profesional",
    description: "Cómo tratamos a los clientes y representamos a la empresa.",
    minutes: 15,
    sections: [
      { title: "Primera impresión", body: "Llega a tiempo, con uniforme, y saluda al cliente con cortesía. Si vas a llegar tarde, avisa a tu supervisor de inmediato." },
      { title: "Comunicación", body: "Sé amable y breve. Si un cliente pide trabajo extra o un cambio, comunícalo a tu supervisor o a la gerencia en lugar de acordar precios tú mismo." },
      { title: "Privacidad", body: "Nunca compartas información de clientes, fotos de su casa ni detalles de otros clientes. Usa el teléfono solo para tareas de trabajo." },
    ],
  },
};

const pt: Record<TemplateKey, Template> = {
  INTRO: {
    title: "Apresentação da empresa",
    description: "Quem somos, como trabalhamos e com quem falar.",
    minutes: 15,
    sections: [
      { title: "Boas-vindas", body: "Bem-vindo à equipe! Substitua este texto pela história, missão e pelo que torna o serviço da sua empresa diferente." },
      { title: "Como é um dia de trabalho", body: "- Confira seus trabalhos no app na noite anterior.\n- Chegue no horário e inicie o cronômetro do trabalho.\n- Siga a lista de tarefas e tire fotos de antes e depois.\n- Finalize o trabalho no app quando a lista estiver completa." },
      { title: "Com quem falar", body: "Escreva para a gerência em Mensagens no app para dúvidas sobre agenda, pagamento ou clientes. Adicione aqui o telefone do escritório e um contato de emergência." },
    ],
  },
  STANDARDS: {
    title: "Padrões de limpeza da empresa",
    description: "Como fica um cômodo pronto na nossa empresa.",
    minutes: 20,
    sections: [
      { title: "De cima para baixo, do seco ao molhado", body: "Tire o pó das superfícies altas primeiro e depois desça. Tirar o pó e aspirar vem antes da limpeza úmida e de passar pano." },
      { title: "Cômodo por cômodo", body: "- Cozinha: bancadas, pia, frentes de eletrodomésticos, portas de armários.\n- Banheiros: vaso, box/banheira, pia, espelho, metais.\n- Quartos e salas: pó, aspirar, passar pano, organizar.\nAdapte esta lista aos seus próprios padrões." },
      { title: "Toques finais", body: "Arrume almofadas e toalhas, esvazie o lixo e troque os sacos, e deixe cada cômodo como você gostaria de encontrá-lo." },
    ],
  },
  SAFETY: {
    title: "Segurança com produtos químicos e equipamentos",
    description: "Uso seguro de produtos e equipamentos.",
    minutes: 20,
    sections: [
      { title: "Nunca misture produtos", body: "Nunca misture água sanitária com amoníaco ou ácidos (por exemplo, alguns limpadores de vaso). Use um produto por vez e enxágue entre um e outro." },
      { title: "Equipamento de proteção", body: "Use luvas com todos os produtos químicos. Use proteção para os olhos ao borrifar acima dos ombros. Mantenha o ambiente ventilado." },
      { title: "Equipamentos", body: "Verifique fios e tomadas do aspirador antes de usar. Use uma escadinha, nunca móveis, para alcançar lugares altos. Informe equipamentos danificados ao seu supervisor. Adicione aqui links para as fichas de segurança dos seus produtos." },
    ],
  },
  BATH_KITCHEN: {
    title: "Procedimentos de limpeza de banheiro e cozinha",
    description: "Procedimentos passo a passo para os dois cômodos mais importantes.",
    minutes: 25,
    sections: [
      { title: "Banheiro", body: "1. Aplique o produto no vaso, banheira e box e deixe agir.\n2. Tire o pó e limpe espelho e metais.\n3. Esfregue box/banheira, depois a pia, depois o vaso (a parte interna por último).\n4. Passe pano no chão indo em direção à porta." },
      { title: "Cozinha", body: "1. Libere e limpe bancadas e revestimento.\n2. Limpe frentes e puxadores dos eletrodomésticos.\n3. Limpe a pia e a torneira por último.\n4. Varra e passe pano no chão." },
      { title: "Panos separados", body: "Use panos separados e de cores diferentes para banheiros e cozinhas. Nunca use um pano do banheiro na cozinha." },
    ],
  },
  SECURITY: {
    title: "Segurança da propriedade do cliente",
    description: "Chaves, códigos, alarmes e respeito à casa do cliente.",
    minutes: 15,
    sections: [
      { title: "As instruções de acesso são confidenciais", body: "As instruções de acesso (chaves, cofre de chaves, códigos de portão e alarme) aparecem no seu trabalho só enquanto ele está agendado. Nunca anote, fotografe ou compartilhe." },
      { title: "Ao entrar e sair", body: "Siga exatamente as instruções do cliente. Tranque as portas e reative o alarme ao sair. Devolva as chaves onde as encontrou." },
      { title: "Respeite a casa", body: "Não abra gavetas particulares nem use os pertences do cliente. Informe imediatamente ao seu supervisor qualquer dano ou algo fora do comum." },
    ],
  },
  INSPECTION: {
    title: "Padrões da inspeção final",
    description: "A vistoria antes de marcar um trabalho como concluído.",
    minutes: 10,
    sections: [
      { title: "Vistoria", body: "Antes de terminar, percorra cada cômodo com a lista de tarefas. Confira espelhos e inox com boa iluminação." },
      { title: "Fotos", body: "Tire fotos de 'depois' da cozinha e dos banheiros. Se algo não pôde ser feito, tire uma foto de 'problema' e explique em uma mensagem." },
      { title: "Encerramento", body: "Só marque o trabalho como concluído quando a lista estiver completa. Seu supervisor pode conferir um cômodo antes de sair." },
    ],
  },
  CONDUCT: {
    title: "Atendimento ao cliente e conduta profissional",
    description: "Como tratamos os clientes e representamos a empresa.",
    minutes: 15,
    sections: [
      { title: "Primeira impressão", body: "Chegue no horário, de uniforme, e cumprimente o cliente com educação. Se for se atrasar, avise seu supervisor imediatamente." },
      { title: "Comunicação", body: "Seja simpático e objetivo. Se o cliente pedir um serviço extra ou uma mudança, repasse ao seu supervisor ou à gerência em vez de combinar preços por conta própria." },
      { title: "Privacidade", body: "Nunca compartilhe informações de clientes, fotos da casa deles ou detalhes de outros clientes. Use o celular apenas para tarefas do trabalho." },
    ],
  },
};

const ALL: Record<Locale, Record<TemplateKey, Template>> = { en, es, pt };

export function getTemplate(key: TemplateKey, locale: Locale): Template {
  return ALL[locale]?.[key] ?? en[key];
}

export function isTemplateKey(v: unknown): v is TemplateKey {
  return typeof v === "string" && (TEMPLATE_KEYS as readonly string[]).includes(v);
}

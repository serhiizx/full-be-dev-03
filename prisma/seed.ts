import bcrypt from "bcrypt";
import prisma from "./client.ts";
import type { Category } from "../generated/prisma/client.ts";

const PASSWORD = "password123";

const users = [
  { username: "ivan_petrenko", email: "ivan@example.com", name: "Іван" },
  { username: "olena_koval", email: "olena@example.com", name: "Олена" },
  { username: "taras_shevchuk", email: "taras@example.com", name: "Тарас" },
];

const announcements: {
  author: string;
  title: string;
  description: string;
  price: number;
  category: Category;
}[] = [
  {
    author: "ivan_petrenko",
    title: "Продам ноутбук ASUS",
    description: "Відмінний стан, 16GB RAM, SSD 512GB, батарея тримає 6 годин.",
    price: 18000,
    category: "sale",
  },
  {
    author: "ivan_petrenko",
    title: "Продам гірський велосипед",
    description: "Гірський велосипед, 21 швидкість, рама 19 дюймів, нові покришки.",
    price: 8000,
    category: "sale",
  },
  {
    author: "ivan_petrenko",
    title: "Ремонт ноутбуків і ПК",
    description: "Чистка, заміна термопасти, встановлення системи. Виїзд по Києву.",
    price: 600,
    category: "service",
  },
  {
    author: "ivan_petrenko",
    title: "Шукаю Junior Node.js розробника",
    description: "Невелика продуктова команда, віддалено, Express і PostgreSQL.",
    price: 35000,
    category: "job",
  },
  {
    author: "ivan_petrenko",
    title: "Віддам кошенят у добрі руки",
    description: "Двоє кошенят, 2 місяці, привчені до лотка. Ціна символічна.",
    price: 1,
    category: "other",
  },
  {
    author: "olena_koval",
    title: "Продам iPhone 13 128GB",
    description: "Стан акумулятора 89%, повний комплект, без подряпин на екрані.",
    price: 17500,
    category: "sale",
  },
  {
    author: "olena_koval",
    title: "Репетитор з англійської мови",
    description: "Підготовка до IELTS і розмовна практика. Онлайн, 60 хвилин заняття.",
    price: 450,
    category: "service",
  },
  {
    author: "olena_koval",
    title: "Продам дитячий візочок",
    description: "Візочок 2 в 1, користувалися один сезон, є дощовик і москітна сітка.",
    price: 5200,
    category: "sale",
  },
  {
    author: "olena_koval",
    title: "Потрібен бариста у кав'ярню",
    description: "Центр Львова, графік 2 через 2, навчаємо з нуля, чайові ваші.",
    price: 22000,
    category: "job",
  },
  {
    author: "olena_koval",
    title: "Фотосесія на природі",
    description: "Індивідуальна або сімейна зйомка, 40 оброблених фото за тиждень.",
    price: 2500,
    category: "service",
  },
  {
    author: "olena_koval",
    title: "Здам місце на паркінгу",
    description: "Підземний паркінг біля метро Лівобережна, охорона, оплата помісячно.",
    price: 1800,
    category: "other",
  },
  {
    author: "taras_shevchuk",
    title: "Продам електрогітару Yamaha",
    description: "Yamaha Pacifica 112, чохол і кабель у комплекті, грали вдома.",
    price: 9500,
    category: "sale",
  },
  {
    author: "taras_shevchuk",
    title: "Вантажні перевезення до 2 тонн",
    description: "Квартирні та офісні переїзди, вантажники, робота без вихідних.",
    price: 1200,
    category: "service",
  },
  {
    author: "taras_shevchuk",
    title: "Продам ігровий ноутбук Lenovo",
    description: "Legion 5, RTX 3060, 32GB RAM, гарантія ще пів року, є чек.",
    price: 39000,
    category: "sale",
  },
  {
    author: "taras_shevchuk",
    title: "Шукаю водія категорії B",
    description: "Доставка замовлень по місту власним авто компанії, повна зайнятість.",
    price: 28000,
    category: "job",
  },
  {
    author: "taras_shevchuk",
    title: "Продам письмовий стіл",
    description: "Стіл 120 на 60 см, дуб сонома, дві шухляди, самовивіз з Подолу.",
    price: 2300,
    category: "sale",
  },
  {
    author: "taras_shevchuk",
    title: "Уроки гри на гітарі",
    description: "Для початківців і тих, хто продовжує. Перше заняття безкоштовне для учня.",
    price: 400,
    category: "service",
  },
  {
    author: "taras_shevchuk",
    title: "Обміняю книжки з програмування",
    description: "Маю Clean Code і You Don't Know JS, шукаю книжки про бази даних.",
    price: 150,
    category: "other",
  },
];

async function main() {
  const password = await bcrypt.hash(PASSWORD, 10);
  const ids = new Map<string, number>();

  for (const user of users) {
    const saved = await prisma.user.upsert({
      where: { username: user.username },
      update: { email: user.email, name: user.name, password },
      create: { ...user, password },
      select: { id: true },
    });
    ids.set(user.username, saved.id);
  }

  await prisma.announcement.deleteMany({
    where: { userId: { in: [...ids.values()] } },
  });

  const hour = 60 * 60 * 1000;
  const start = Date.now() - announcements.length * hour;

  await prisma.announcement.createMany({
    data: announcements.map(({ author, ...announcement }, index) => {
      const createdAt = new Date(start + index * hour);
      return {
        ...announcement,
        userId: ids.get(author)!,
        createdAt,
        updatedAt: createdAt,
      };
    }),
  });

  console.log(
    `Seeded ${users.length} users and ${announcements.length} announcements`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

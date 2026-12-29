// Catalogue of preview states (titles for the index; the props live in [screen]/[state]/page.tsx).
export const SCREENS = [
  {
    id: "home",
    title: "Главная",
    route: "/",
    states: [
      { id: "guest", title: "Гость", note: "Что это и как начать" },
      { id: "step", title: "Новый игрок", note: "Следующий шаг" },
      { id: "code", title: "Игра ждёт код", note: "Поле прямо на главной" },
      { id: "player", title: "Игрок вернулся", note: "Всё новое по блокам" },
      { id: "empty", title: "Пока пусто", note: "Нет ни записей, ни событий" },
    ],
  },
  {
    id: "login",
    title: "Экран 1 · Вход через Telegram",
    route: "/login",
    states: [
      {
        id: "default",
        title: "Стандартный",
        note: "Заголовок, карточка входа, преимущества",
      },
      { id: "loading", title: "Загрузка", note: "Открываем Telegram…" },
      {
        id: "cancelled",
        title: "Отмена авторизации",
        note: "Окно Telegram закрыто",
      },
      {
        id: "error",
        title: "Ошибка проверки",
        note: "Не удалось подтвердить вход",
      },
      {
        id: "blocked",
        title: "Аккаунт заблокирован",
        note: "Причина, срок и контакт",
      },
    ],
  },
  {
    id: "onboarding",
    title: "Экран 2 · Привязка Minecraft и доступ",
    route: "/onboarding/minecraft",
    states: [
      { id: "empty", title: "1. Пустая форма", note: "Telegram ✓ → Minecraft" },
      { id: "filled", title: "2. Ник заполнен", note: "Превью аватара" },
      {
        id: "invite",
        title: "3. Приглашение",
        note: "Код подставлен из ссылки",
      },
      {
        id: "application",
        title: "4. Заявка",
        note: "Раскрытая короткая форма",
      },
      {
        id: "taken",
        title: "5. Ник занят",
        note: "Понятное сообщение об ошибке",
      },
      {
        id: "pending",
        title: "6. Заявка на рассмотрении",
        note: "Ожидается решение администрации",
      },
      {
        id: "syncing",
        title: "7. Доступ одобрен",
        note: "Whitelist синхронизируется",
      },
      {
        id: "ready",
        title: "8. Доступ готов",
        note: "Требуется первый вход в Minecraft",
      },
      {
        id: "rejected",
        title: "Заявка отклонена",
        note: "Причина и дата новой попытки",
      },
    ],
  },
  {
    id: "dashboard",
    title: "Экран 3 · Личный кабинет",
    route: "/dashboard",
    states: [
      {
        id: "new",
        title: "Новый игрок",
        note: "Приоритет: настроить Minecraft",
      },
      {
        id: "pending",
        title: "Заявка на рассмотрении",
        note: "Без ложных обещаний про whitelist",
      },
      {
        id: "preparing",
        title: "Доступ одобрен, whitelist готовится",
        note: "Адрес пока скрыт",
      },
      {
        id: "ready",
        title: "Можно подключаться",
        note: "Нужен первый вход и подтверждение ника",
      },
      {
        id: "code",
        title: "Игрок на сервере, ждём код",
        note: "Поле для кода из чата игры",
      },
      {
        id: "active",
        title: "Активный игрок",
        note: "Личная статистика, проекты и допуск",
      },
      { id: "invited", title: "Зовут в гильдию", note: "Приглашение, дел нет" },
    ],
  },
  {
    id: "platform",
    title: "Платформа",
    route: "/players, /social, /wiki",
    states: [
      { id: "profile", title: "Профиль", note: "Всё открыто" },
      {
        id: "profile-closed",
        title: "Закрытый профиль",
        note: "Скрытые блоки не показаны",
      },
      { id: "privacy", title: "Кто что видит", note: "Таблица уровней" },
      { id: "builds", title: "Постройки", note: "Список" },
      { id: "build", title: "Постройка", note: "С местом и комментариями" },
      {
        id: "build-invited",
        title: "Приглашение в соавторы",
        note: "Место не указано",
      },
      { id: "project", title: "Проект", note: "Этапы, новости и трасса" },
      {
        id: "project-owner",
        title: "Проект организатора",
        note: "Вклад ждёт подтверждения",
      },
      { id: "events", title: "События", note: "Месяц и ближайшие события" },
      { id: "event", title: "Событие", note: "Регистрация открыта" },
      {
        id: "event-joined",
        title: "Событие",
        note: "Вы записаны, черновик организатора",
      },
      { id: "event-done", title: "Событие", note: "Итоги" },
      {
        id: "event-requests",
        title: "Событие",
        note: "Заявки, которые разбирает организатор",
      },
      { id: "notifications", title: "Уведомления", note: "Входящие" },
      {
        id: "notification-settings",
        title: "Настройка уведомлений",
        note: "Что и куда присылать",
      },
      { id: "feed", title: "Лента", note: "Записи, хроника и «сейчас в мире»" },
      { id: "chronicle", title: "Хроника мира", note: "По дням, с итогами" },
      { id: "post", title: "Публикация", note: "Своя, с комментариями" },
      { id: "messages", title: "Личные сообщения", note: "Все собеседники" },
      { id: "progress", title: "Достижения", note: "И статистика игры" },
      { id: "bookmarks", title: "Закладки", note: "Всех видов" },
      { id: "collections", title: "Подборки мест", note: "Список" },
      { id: "collection", title: "Подборка мест", note: "Своя, открытая" },
      { id: "collection-form", title: "Подборка: правка", note: "Выбор мест" },
      { id: "wiki", title: "Энциклопедия", note: "Все статьи" },
      {
        id: "wiki-article",
        title: "Статья энциклопедии",
        note: "Место на карте и открытия",
      },
    ],
  },
  {
    id: "tg",
    title: "Приложение в Telegram",
    route: "/tg",
    states: [
      { id: "entry", title: "Вход", note: "Открыто не из Telegram" },
      { id: "home", title: "Главная", note: "Игрок с допуском" },
      { id: "home-new", title: "Главная", note: "Новый человек без ника" },
      { id: "home-code", title: "Главная", note: "Игра ждёт код" },
      { id: "events", title: "События", note: "Запись прямо в списке" },
      { id: "inbox", title: "Входящие", note: "Уведомления" },
      { id: "me", title: "Профиль", note: "Статистика и настройки" },
      { id: "more", title: "Ещё", note: "Все разделы" },
    ],
  },
  {
    id: "admin-bridge",
    title: "Админка · Игровой сервер",
    route: "/admin/bridge",
    states: [
      { id: "empty", title: "Сервер не добавлен", note: "Первое подключение" },
      {
        id: "full",
        title: "Сервер работает",
        note: "Ключи, расхождения, очередь и ошибки",
      },
    ],
  },
] as const;

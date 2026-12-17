"""Idempotent demo LMS data seeder for academy-service (Qolqanat).

Seeds:
- 6 published courses across all 5 categories + 1 archived course
- Modules and detailed sign-language / smart-glove lessons
- Multi-day lesson_progress records (for rich analytics charts & activity calendar)
- 4 practice_slots + confirmed slot_bookings (including a capacity=1 slot for concurrency demos)
- 4 multi-stage applications (submitted, under_review, approved, rejected)
- 4 activity_logs entries with before/after snapshots (for Activity History & Undo)
"""

import asyncio
import json
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from src.activity.model import ActivityLog
from src.applications.model import Application
from src.bookings.model import PracticeSlot, SlotBooking
from src.core.config import settings
from src.courses.model import Course
from src.lesssons.model import Lesson
from src.modules.model import Module
from src.progress.model import LessonProgress
from src.storage.model import Storage  # noqa: F401 (registers storage table FK)


DEMO_COURSES = [
    {
        "title": "Основы казахского жестового языка (КЖЯ)",
        "description": (
            "Пошаговый вводный курс для начинающих: базовые приветствия, представление себя, "
            "слова о семье, мимика и построение первых понятных диалогов без голоса."
        ),
        "category": "basics",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Первые жесты и знакомство",
                "lessons": [
                    {
                        "title": "Приветствия: «Сәлем», «Қайырлы таң», «Қалың қалай?»",
                        "content": (
                            "Начинаем с ключевых приветствий в казахском и русском жестовом языке.\n\n"
                            "1. «Сәлем / Привет» — открытая ладонь на уровне плеча, мягкое движение от себя.\n"
                            "2. «Қалың қалай? / Как дела?» — выразительная вопросительная мимика бровей обязательна.\n"
                            "3. Совет: включите зеркальный режим плеера и повторите каждый жест 5 раз в темпе 0.75×."
                        ),
                        "target_gesture": "Сәлем / Привет",
                        "is_interactive": True,
                    },
                    {
                        "title": "Знакомство: имя, возраст и откуда вы",
                        "content": (
                            "Учимся рассказывать о себе: «Менің атым…», «Мен Алматыданмын», «Танысқаныма қуаныштымын».\n\n"
                            "В жестовых языках порядок слов часто начинается с темы высказывания, а имя произносится "
                            "дактилем либо личным именным жестом."
                        ),
                        "target_gesture": "Менің атым",
                        "is_interactive": False,
                    },
                    {
                        "title": "Вежливые фразы: «Рахмет», «Кешіріңіз», «Өтінемін»",
                        "content": (
                            "Этикет общения с глухими и слабослышащими собеседниками:\n"
                            "- Как вежливо привлечь внимание (мягкое касание плеча или взмах в поле зрения).\n"
                            "- Жесты благодарности и извинения с правильной артикуляцией."
                        ),
                        "target_gesture": "Рахмет / Спасибо",
                        "is_interactive": True,
                    },
                ],
            },
            {
                "title": "Модуль 2. Семья и мимика",
                "lessons": [
                    {
                        "title": "Члены семьи: мама, папа, брат, сестра, друзья",
                        "content": (
                            "Осваиваем жесты родственных связей и учимся отличать мужской и женский род "
                            "по опорным точкам жеста на лице и груди."
                        ),
                        "target_gesture": "Отбасы / Семья",
                        "is_interactive": False,
                    },
                    {
                        "title": "Роль мимики и немануальных маркеров",
                        "content": (
                            "В жестовом языке до 40% грамматики передаётся бровями, наклоном головы и направлением взгляда.\n"
                            "Разбираем разницу между утверждением, вопросом и отрицанием."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                    {
                        "title": "Итоговый мини-диалог знакомства",
                        "content": (
                            "Собираем все изученные жесты в связный диалог из 6 реплик. "
                            "Вы также можете потренировать порядок слов в ИИ-ассистенте Qolqanat во вкладке «Слова → фраза»."
                        ),
                        "target_gesture": "Танысқаныма қуаныштымын",
                        "is_interactive": True,
                    },
                ],
            },
        ],
    },
    {
        "title": "Дактильная азбука от А до Я",
        "description": (
            "Полное освоение дактилологии: кириллица и специфические буквы казахского алфавита "
            "(Ә, Ө, Ү, Ұ, Қ, Ғ, Ң), постановка кисти и тренировка скорости считывания."
        ),
        "category": "dactyl",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Базовые буквы и постановка кисти",
                "lessons": [
                    {
                        "title": "Правильное положение руки и зона дактилирования",
                        "content": (
                            "Кисть держится на уровне груди или правого плеча, локоть расслаблен. "
                            "Избегайте «подпрыгивания» руки при переходе между буквами — это ускоряет понимание собеседником."
                        ),
                        "target_gesture": "А — Б — В",
                        "is_interactive": True,
                    },
                    {
                        "title": "Гласные и согласные первой половины алфавита",
                        "content": (
                            "Отрабатываем конфигурации пальцев для букв А–О. Особое внимание уделяем "
                            "схожим парам (Е/Ё, И/Й, Ш/Щ) и чёткому развороту ладони."
                        ),
                        "target_gesture": "Дактиль А–О",
                        "is_interactive": False,
                    },
                    {
                        "title": "Специфические казахские буквы: Ә, Ө, Ү, Қ, Ғ, Ң",
                        "content": (
                            "Разбираем отличительные движения для специфических букв казахского алфавита "
                            "и практикуем имена и названия городов Казахстана (Алматы, Астана, Қарағанды, Өскемен)."
                        ),
                        "target_gesture": "Қазақстан",
                        "is_interactive": True,
                    },
                ],
            },
            {
                "title": "Модуль 2. Скорость и беглое чтение",
                "lessons": [
                    {
                        "title": "Плавные связки и ритм дактилирования",
                        "content": (
                            "Учимся не застревать на отдельных буквах, а читать дактиль слогами. "
                            "Практическое упражнение: 15 распространённых слов в темпе 1 буква в секунду."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                    {
                        "title": "Практикум: дактильный диктант имён и терминов",
                        "content": (
                            "Закрепляем навык с помощью визуальных карточек и повторения в зеркальном режиме."
                        ),
                        "target_gesture": "Qolqanat",
                        "is_interactive": True,
                    },
                ],
            },
        ],
    },
    {
        "title": "Повседневное общение: город, клиника, кафе",
        "description": (
            "Практический словарь и готовые сценарии для реальной жизни: транспорт, визит к врачу, "
            "покупки, заказ в кафе и обращение за помощью в экстренных ситуациях."
        ),
        "category": "everyday",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Транспорт, кафе и покупки",
                "lessons": [
                    {
                        "title": "В городе: автобус, метро, адрес и маршруты",
                        "content": (
                            "Жесты направлений (налево, направо, прямо, остановка, пересадка) и числа "
                            "для номеров маршрутов и времени ожидания."
                        ),
                        "target_gesture": "Қайда? / Где?",
                        "is_interactive": False,
                    },
                    {
                        "title": "В кафе и магазине: заказ, аллергии и оплата",
                        "content": (
                            "Как быстро показать заказ, уточнить состав блюда, попросить счёт "
                            "и расплатиться картой или QR."
                        ),
                        "target_gesture": "Төлеу / Оплата",
                        "is_interactive": False,
                    },
                ],
            },
            {
                "title": "Модуль 2. Здоровье и экстренная помощь",
                "lessons": [
                    {
                        "title": "На приёме у врача: симптомы и локализация боли",
                        "content": (
                            "Критически важные жесты: температура, головная боль, аллергия, рецепт, "
                            "«мне нужен сурдопереводчик» или текстовый диалог."
                        ),
                        "target_gesture": "Дәрігер / Врач",
                        "is_interactive": True,
                    },
                    {
                        "title": "Экстренные ситуации и вызов помощи",
                        "content": (
                            "Чёткие, заметные жесты для быстрой передачи информации спасателям, полиции "
                            "и прохожим, а также шаблоны фраз для быстрого показа с экрана."
                        ),
                        "target_gesture": "Көмек керек",
                        "is_interactive": True,
                    },
                    {
                        "title": "Разбор реальных диалогов (чек-лист)",
                        "content": (
                            "Повторяем все бытовые сценарии и проверяем понимание с помощью коротких кейсов."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                ],
            },
        ],
    },
    {
        "title": "Умная перчатка Qolqanat: калибровка и практика",
        "description": (
            "Интерактивный практикум по работе с перчаткой Qolqanat (ESP32, flex-датчики, IMU, ESP-NOW и BLE): "
            "калибровка изгиба пальцев, диагностика сигналов и отработка базовых жестов."
        ),
        "category": "glove",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Подключение и калибровка сенсоров",
                "lessons": [
                    {
                        "title": "Устройство перчатки: ESP32, 5 flex-датчиков и IMU",
                        "content": (
                            "Как работает двуручный комплект Qolqanat:\n"
                            "- Левая перчатка передаёт телеметрию правой по энергоэффективному протоколу ESP-NOW.\n"
                            "- Правая перчатка объединяет кадр и отправляет данные на смартфон по BLE."
                        ),
                        "target_gesture": "Калибровка 0°",
                        "is_interactive": False,
                    },
                    {
                        "title": "Калибровка открытой ладони и сжатого кулака",
                        "content": (
                            "Перед первой сессией запишите два опорных положения для каждого из 5 пальцев: "
                            "полное разгибание (0%) и полный сгиб (100%). Это устраняет погрешности анатомии кисти."
                        ),
                        "target_gesture": "Открытая ладонь",
                        "is_interactive": True,
                    },
                ],
            },
            {
                "title": "Модуль 2. Отработка жестов с переводом в текст",
                "lessons": [
                    {
                        "title": "Практика жестов приветствия и благодарности",
                        "content": (
                            "Выполните серию жестов «Сәлем» и «Рахмет», удерживая конечную фазу 0.8 секунды "
                            "для уверенного распознавания ML-моделью."
                        ),
                        "target_gesture": "Сәлем — Рахмет",
                        "is_interactive": True,
                    },
                    {
                        "title": "Сборка фраз из жестов через ИИ-модуль Qolqanat",
                        "content": (
                            "Перчатка распознаёт отдельные опорные слова (например: «я», «хотеть», «вода»), "
                            "а сервис Gemini в Qolqanat собирает их в грамотное предложение на RU/KZ/EN."
                        ),
                        "target_gesture": "Маған су керек",
                        "is_interactive": True,
                    },
                    {
                        "title": "Диагностика точности и запись на очную проверку в лабораторию",
                        "content": (
                            "Если точность распознавания ниже 90%, проверьте посадку манжеты и запишитесь "
                            "на очный слот калибровки в разделе «Практика» (/practice)."
                        ),
                        "target_gesture": "Мен студентпін",
                        "is_interactive": True,
                    },
                ],
            },
        ],
    },
    {
        "title": "Сурдопедагогика для родителей и преподавателей",
        "description": (
            "Методика визуального обучения и инклюзивной коммуникации: как выстроить комфортную "
            "образовательную среду дома, в школе и вузе без звуковых барьеров."
        ),
        "category": "pedagogy",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Визуальная среда и внимание",
                "lessons": [
                    {
                        "title": "Принципы визуальной доступности на занятии",
                        "content": (
                            "Освещение лица преподавателя, контрастный фон, отсутствие перекрытия рта и рук, "
                            "обязательное текстовое дублирование терминов и инструкций."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                    {
                        "title": "Игровые методики обучения жестам для детей",
                        "content": (
                            "Как вовлечь семью в ежедневную практику с помощью карточек, визуальных историй "
                            "и коротких 10-минутных сессий."
                        ),
                        "target_gesture": "Ойын / Игра",
                        "is_interactive": False,
                    },
                ],
            },
            {
                "title": "Модуль 2. Работа в инклюзивной группе",
                "lessons": [
                    {
                        "title": "Адаптация презентаций, видео и контрольных заданий",
                        "content": (
                            "Чек-лист преподавателя: субтитры, структурированные списки, достаточный контраст "
                            "(WCAG AA/AAA) и понятные письменные критерии оценивания."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                    {
                        "title": "Сопровождение студентов с помощью платформы Qolqanat",
                        "content": (
                            "Как использовать Студию курсов, массовый импорт уроков из CSV и аналитику "
                            "прогресса группы для своевременной поддержки учеников."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                ],
            },
        ],
    },
    {
        "title": "Жесты в университете и на работе",
        "description": (
            "Академическая и профессиональная лексика: лекции, лабораторные работы, командные проекты, "
            "собеседования и защита дипломных работ."
        ),
        "category": "everyday",
        "is_published": True,
        "is_archived": False,
        "modules": [
            {
                "title": "Модуль 1. Учёба и защита проектов",
                "lessons": [
                    {
                        "title": "Университетская лексика: экзамен, проект, дедлайн, команда",
                        "content": (
                            "Изучаем жесты для повседневного общения с преподавателями и одногруппниками: "
                            "расписание, лабораторная, презентация, вопрос, уточнение."
                        ),
                        "target_gesture": "Жоба / Проект",
                        "is_interactive": False,
                    },
                    {
                        "title": "Как структурировать выступление на защите",
                        "content": (
                            "Практические рекомендации по синхронизации слайдов, жестовой речи / текстового вывода "
                            "перчатки и визуального контакта с комиссией."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                ],
            },
            {
                "title": "Модуль 2. Карьера и командная работа",
                "lessons": [
                    {
                        "title": "Собеседование: опыт, сильные стороны и вопросы HR",
                        "content": (
                            "Готовые формулировки для рассказа о проектах, технологическом стеке и удобных "
                            "инструментах текстовой коммуникации в команде."
                        ),
                        "target_gesture": "Жұмыс / Работа",
                        "is_interactive": False,
                    },
                    {
                        "title": "Цифровой этикет в рабочих чатах и таск-трекерах",
                        "content": (
                            "Как эффективно координировать задачи в асинхронной текстовой среде."
                        ),
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                ],
            },
        ],
    },
    {
        "title": "Архив: Пилотный практикум Qolqanat 2025",
        "description": (
            "Архивный курс пилотного запуска 2025 года. Сохраняется в архиве Студии курсов для истории "
            "и демонстрации функции восстановления из архива."
        ),
        "category": "glove",
        "is_published": False,
        "is_archived": True,
        "modules": [
            {
                "title": "Модуль 1. Архивные материалы пилота",
                "lessons": [
                    {
                        "title": "Прототип перчатки v0.9 — обзор датчиков",
                        "content": "Исторические заметки о первом прототипе перчатки Qolqanat.",
                        "target_gesture": "Тест v0.9",
                        "is_interactive": False,
                    },
                    {
                        "title": "Итоги пилотного тестирования в школе-интернате",
                        "content": "Сводка обратной связи от преподавателей и учеников.",
                        "target_gesture": None,
                        "is_interactive": False,
                    },
                ],
            },
        ],
    },
]


async def main() -> None:
    user_map_raw = os.environ.get("SEED_USER_MAP", "")
    user_map: dict[str, str] = json.loads(user_map_raw) if user_map_raw else {}
    csv_raw = os.environ.get("SEED_USERS_CSV", "")
    if csv_raw:
        for pair in csv_raw.split(","):
            if ":" in pair:
                k, v = pair.split(":", 1)
                user_map[k.strip()] = v.strip()

    def uid(name: str, fallback_seed: str) -> uuid.UUID:
        if name in user_map:
            return uuid.UUID(user_map[name])
        return uuid.uuid5(uuid.NAMESPACE_DNS, f"qolqanat.demo.{fallback_seed}")

    admin_id = uid("dias08321", "admin_demo")
    instructor_id = uid("instructor_demo", "instructor_demo")
    student1_id = uid("student_demo", "student_demo")
    student2_id = uid("student_bek", "student_bek")
    student3_id = uid("student_mira", "student_mira")
    dias_student_id = uid("dias", "dias_student")

    engine = create_async_engine(settings.ACADEMY_DATABASE_URL, echo=False)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    now = datetime.now(timezone.utc)
    courses_created = 0
    lessons_created = 0
    course_by_title: dict[str, Course] = {}
    lessons_by_course: dict[str, list[Lesson]] = {}

    async with session_factory() as session:
        # 1. Seed courses, modules, lessons (idempotent by course title)
        for c_spec in DEMO_COURSES:
            existing_course = await session.scalar(
                select(Course).where(Course.title == c_spec["title"])
            )
            if existing_course is None:
                course = Course(
                    title=c_spec["title"],
                    description=c_spec["description"],
                    category=c_spec["category"],
                    is_published=c_spec["is_published"],
                    is_archived=c_spec["is_archived"],
                )
                session.add(course)
                await session.flush()
                courses_created += 1

                course_lessons: list[Lesson] = []
                for m_idx, m_spec in enumerate(c_spec["modules"], start=1):
                    module = Module(
                        course_id=course.id,
                        title=m_spec["title"],
                        order_index=m_idx,
                    )
                    session.add(module)
                    await session.flush()

                    for l_idx, l_spec in enumerate(m_spec["lessons"], start=1):
                        lesson = Lesson(
                            module_id=module.id,
                            title=l_spec["title"],
                            content=l_spec["content"],
                            target_gesture=l_spec["target_gesture"],
                            is_interactive=l_spec["is_interactive"],
                            order_index=l_idx,
                        )
                        session.add(lesson)
                        await session.flush()
                        course_lessons.append(lesson)
                        lessons_created += 1

                course_by_title[c_spec["title"]] = course
                lessons_by_course[c_spec["title"]] = course_lessons
            else:
                course_by_title[c_spec["title"]] = existing_course
                mod_ids = (
                    await session.scalars(select(Module.id).where(Module.course_id == existing_course.id))
                ).all()
                if mod_ids:
                    existing_lessons = (
                        await session.scalars(
                            select(Lesson)
                            .where(Lesson.module_id.in_(mod_ids))
                            .order_by(Lesson.order_index)
                        )
                    ).all()
                else:
                    existing_lessons = []
                lessons_by_course[c_spec["title"]] = existing_lessons

        await session.commit()

        # 2. Seed rich multi-day lesson_progress for users (idempotent ON CONFLICT DO NOTHING)
        all_published_lessons: list[Lesson] = []
        for c_spec in DEMO_COURSES:
            if c_spec["is_published"]:
                all_published_lessons.extend(lessons_by_course.get(c_spec["title"], []))

        progress_plan: list[tuple[uuid.UUID, list[tuple[int, int]]]] = [
            # (user_id, [(lesson_idx, days_ago), ...])
            (
                admin_id,
                [
                    (0, 14), (1, 14), (2, 12), (3, 10), (4, 9), (5, 7),  # basics 100%
                    (6, 6), (7, 5), (8, 4),                              # dactyl 60%
                    (11, 3), (12, 2),                                    # everyday 40%
                    (16, 2), (17, 1), (18, 1), (19, 0),                  # glove 80%
                    (21, 0),                                             # pedagogy 25%
                ],
            ),
            (
                dias_student_id,
                [
                    (0, 10), (1, 9), (2, 8), (3, 5),
                    (6, 4), (7, 3),
                    (16, 2), (17, 1), (18, 0),
                ],
            ),
            (
                student1_id,
                [
                    (0, 20), (1, 19), (2, 18), (3, 16), (4, 15), (5, 13),
                    (6, 11), (7, 10), (8, 8), (9, 6), (10, 5),
                    (11, 4), (12, 3), (13, 2), (16, 1), (17, 0),
                ],
            ),
            (
                student2_id,
                [
                    (0, 12), (1, 11), (6, 9), (7, 7), (11, 5),
                    (16, 4), (17, 3), (21, 2), (22, 1), (25, 0),
                ],
            ),
            (
                student3_id,
                [
                    (0, 6), (1, 4), (6, 2), (21, 1), (25, 0),
                ],
            ),
        ]

        progress_rows = []
        for target_uid, entries in progress_plan:
            for l_idx, days_ago in entries:
                if l_idx < len(all_published_lessons):
                    progress_rows.append(
                        {
                            "user_id": target_uid,
                            "lesson_id": all_published_lessons[l_idx].id,
                            "completed_at": now - timedelta(days=days_ago, hours=(l_idx % 6) + 1),
                        }
                    )

        if progress_rows:
            stmt = pg_insert(LessonProgress).values(progress_rows).on_conflict_do_nothing(
                index_elements=["user_id", "lesson_id"]
            )
            await session.execute(stmt)
        await session.commit()

        # 3. Seed practice_slots + slot_bookings (idempotent by slot title)
        basics_course = course_by_title.get("Основы казахского жестового языка (КЖЯ)")
        glove_course = course_by_title.get("Умная перчатка Qolqanat: калибровка и практика")
        dactyl_course = course_by_title.get("Дактильная азбука от А до Я")
        pedagogy_course = course_by_title.get("Сурдопедагогика для родителей и преподавателей")

        slot_specs = [
            {
                "title": "Индивидуальная калибровка умной перчатки Qolqanat (1 место)",
                "description": (
                    "Персональная 60-минутная сессия с инженером: настройка flex-датчиков под вашу кисть "
                    "и проверка точности распознавания жестов. Идеально для проверки конкурентного бронирования."
                ),
                "instructor_name": "Данияр Сериков",
                "location": "Лаборатория Qolqanat, ауд. 304 / Online",
                "course_id": glove_course.id if glove_course else None,
                "starts_at": (now + timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0),
                "ends_at": (now + timedelta(days=1)).replace(hour=11, minute=0, second=0, microsecond=0),
                "capacity": 1,
                "bookings": [],
            },
            {
                "title": "Разговорный клуб КЖЯ: повседневные диалоги",
                "description": (
                    "Живая практика без голоса в мини-группе: отрабатываем знакомство, кафе, транспорт и мимику."
                ),
                "instructor_name": "Айгерим Нурланова",
                "location": "Инклюзивный центр Qolqanat / Zoom (видео)",
                "course_id": basics_course.id if basics_course else None,
                "starts_at": (now + timedelta(days=2)).replace(hour=15, minute=0, second=0, microsecond=0),
                "ends_at": (now + timedelta(days=2)).replace(hour=16, minute=30, second=0, microsecond=0),
                "capacity": 5,
                "bookings": [
                    (student1_id, "Алина Касымова"),
                    (student2_id, "Бекзат Омаров"),
                ],
            },
            {
                "title": "Дактильный тренажёр: скорость и точность чтения",
                "description": (
                    "Отработка беглого чтения казахского и русского дактиля в парах с обратной связью сурдопедагога."
                ),
                "instructor_name": "Данияр Сериков",
                "location": "Online-комната Qolqanat",
                "course_id": dactyl_course.id if dactyl_course else None,
                "starts_at": (now + timedelta(days=3)).replace(hour=12, minute=0, second=0, microsecond=0),
                "ends_at": (now + timedelta(days=3)).replace(hour=13, minute=0, second=0, microsecond=0),
                "capacity": 4,
                "bookings": [
                    (student1_id, "Алина Касымова"),
                    (student3_id, "Мира Тлеуова"),
                ],
            },
            {
                "title": "Мастер-класс по сурдопедагогике для преподавателей",
                "description": (
                    "Практический разбор адаптации учебных материалов и работы с глухими студентами (все места заняты)."
                ),
                "instructor_name": "Айгерим Нурланова",
                "location": "Конференц-зал Qolqanat",
                "course_id": pedagogy_course.id if pedagogy_course else None,
                "starts_at": (now + timedelta(days=5)).replace(hour=14, minute=0, second=0, microsecond=0),
                "ends_at": (now + timedelta(days=5)).replace(hour=15, minute=30, second=0, microsecond=0),
                "capacity": 2,
                "bookings": [
                    (student1_id, "Алина Касымова"),
                    (student2_id, "Бекзат Омаров"),
                ],
            },
        ]

        slots_created = 0
        for s_spec in slot_specs:
            existing_slot = await session.scalar(
                select(PracticeSlot).where(PracticeSlot.title == s_spec["title"])
            )
            if existing_slot is None:
                slot = PracticeSlot(
                    title=s_spec["title"],
                    description=s_spec["description"],
                    instructor_name=s_spec["instructor_name"],
                    location=s_spec["location"],
                    course_id=s_spec["course_id"],
                    starts_at=s_spec["starts_at"],
                    ends_at=s_spec["ends_at"],
                    capacity=s_spec["capacity"],
                    is_active=True,
                )
                session.add(slot)
                await session.flush()
                slots_created += 1

                for b_uid, b_name in s_spec["bookings"]:
                    session.add(
                        SlotBooking(
                            slot_id=slot.id,
                            user_id=b_uid,
                            participant_name=b_name,
                            status="confirmed",
                        )
                    )
        await session.commit()

        # 4. Seed multi-stage applications (idempotent by applicant_name + application_type)
        app_specs = [
            {
                "user_id": student1_id,
                "applicant_name": "Алина Касымова",
                "application_type": "glove_training",
                "course_id": glove_course.id if glove_course else None,
                "motivation": (
                    "Прошла базовый курс КЖЯ и дактиль. Хочу пройти очную тренировку с умной перчаткой Qolqanat "
                    "для использования на занятиях в университете."
                ),
                "status": "submitted",
                "reviewer_id": None,
                "reviewer_comment": None,
            },
            {
                "user_id": student2_id,
                "applicant_name": "Бекзат Омаров",
                "application_type": "certification",
                "course_id": basics_course.id if basics_course else None,
                "motivation": (
                    "Завершаю практические модули и готов сдать итоговую аттестацию на сертификат уровня A2 по КЖЯ."
                ),
                "status": "under_review",
                "reviewer_id": instructor_id,
                "reviewer_comment": "Заявка взята в работу, проверяем видеозадание по финальному диалогу.",
            },
            {
                "user_id": dias_student_id,
                "applicant_name": "Диас Аубакиров",
                "application_type": "glove_training",
                "course_id": glove_course.id if glove_course else None,
                "motivation": (
                    "Хочу протестировать калибровку flex-датчиков перчатки и перевод базовых жестов в текст."
                ),
                "status": "approved",
                "reviewer_id": instructor_id,
                "reviewer_comment": "Одобрено! Запишитесь на любой удобный слот во вкладке «Слоты практики».",
            },
            {
                "user_id": student3_id,
                "applicant_name": "Мира Тлеуова",
                "application_type": "instructor_role",
                "course_id": pedagogy_course.id if pedagogy_course else None,
                "motivation": (
                    "Хочу присоединиться к команде преподавателей Qolqanat и вести практикумы для начинающих."
                ),
                "status": "rejected",
                "reviewer_id": admin_id,
                "reviewer_comment": (
                    "Пока отклонено: завершите курс «Сурдопедагогика для родителей и преподавателей» и подайте заявку повторно."
                ),
            },
        ]

        apps_created = 0
        seeded_apps: list[Application] = []
        for a_spec in app_specs:
            existing_app = await session.scalar(
                select(Application).where(
                    Application.applicant_name == a_spec["applicant_name"],
                    Application.application_type == a_spec["application_type"],
                )
            )
            if existing_app is None:
                app_obj = Application(**a_spec)
                session.add(app_obj)
                await session.flush()
                apps_created += 1
                seeded_apps.append(app_obj)
            else:
                seeded_apps.append(existing_app)
        await session.commit()

        # 5. Seed activity_logs (only if empty so real user Undo actions are preserved)
        existing_logs_count = len((await session.scalars(select(ActivityLog.id).limit(1))).all())
        logs_created = 0
        if existing_logs_count == 0 and basics_course and glove_course:
            archive_course = course_by_title.get("Архив: Пилотный практикум Qolqanat 2025")
            demo_logs = [
                ActivityLog(
                    actor_id=instructor_id,
                    actor_role="instructor",
                    entity_type="course",
                    entity_id=basics_course.id,
                    entity_title=basics_course.title,
                    action="update",
                    before_data={
                        "title": "Основы КЖЯ (черновик)",
                        "category": "basics",
                        "is_published": False,
                        "is_archived": False,
                    },
                    after_data={
                        "title": basics_course.title,
                        "category": "basics",
                        "is_published": True,
                        "is_archived": False,
                    },
                    created_at=now - timedelta(hours=18),
                ),
                ActivityLog(
                    actor_id=instructor_id,
                    actor_role="instructor",
                    entity_type="course",
                    entity_id=glove_course.id,
                    entity_title=glove_course.title,
                    action="create",
                    before_data=None,
                    after_data={
                        "title": glove_course.title,
                        "category": "glove",
                        "is_published": True,
                        "is_archived": False,
                    },
                    created_at=now - timedelta(hours=12),
                ),
            ]
            if archive_course:
                demo_logs.append(
                    ActivityLog(
                        actor_id=admin_id,
                        actor_role="admin",
                        entity_type="course",
                        entity_id=archive_course.id,
                        entity_title=archive_course.title,
                        action="archive",
                        before_data={"is_archived": False, "is_published": True},
                        after_data={"is_archived": True, "is_published": False},
                        created_at=now - timedelta(hours=5),
                    )
                )
            if len(seeded_apps) >= 2:
                demo_logs.append(
                    ActivityLog(
                        actor_id=instructor_id,
                        actor_role="instructor",
                        entity_type="application",
                        entity_id=seeded_apps[1].id,
                        entity_title=f"Заявка: {seeded_apps[1].applicant_name}",
                        action="transition",
                        before_data={"status": "submitted", "reviewer_comment": None},
                        after_data={
                            "status": "under_review",
                            "reviewer_comment": seeded_apps[1].reviewer_comment,
                        },
                        created_at=now - timedelta(hours=2),
                    )
                )
            session.add_all(demo_logs)
            logs_created = len(demo_logs)
            await session.commit()

    await engine.dispose()
    print(
        json.dumps(
            {
                "courses_created": courses_created,
                "lessons_created": lessons_created,
                "progress_records_attempted": len(progress_rows),
                "slots_created": slots_created,
                "applications_created": apps_created,
                "activity_logs_created": logs_created,
            },
            ensure_ascii=False,
        )
    )


if __name__ == "__main__":
    if sys.platform.startswith("win"):
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(main())

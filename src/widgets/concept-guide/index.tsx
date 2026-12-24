import { useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  EyeOff,
  GitBranch,
  Layers,
  ShieldCheck,
  Tag,
  Users,
} from "lucide-react";
import { printHtmlAsPdf } from "../../entities/task";

interface Props {
  onBack: () => void;
}

export function ConceptGuide({ onBack }: Props) {
  const articleRef = useRef<HTMLElement>(null);

  const handleExportPdf = () => {
    const content = articleRef.current?.innerHTML ?? "";
    const html = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>VIVI MED — Как устроен раздел «Задачи»</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Manrope, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #1f1817; font-size: 11px; line-height: 1.5; margin: 0; }
    .guide-top-bar, .guide-bottom-bar { display: none !important; }
    .guide-hero { border-bottom: 1.5px solid #1f1817; padding-bottom: 12px; margin-bottom: 16px; }
    .guide-eyebrow { font-size: 9px; letter-spacing: 0.08em; color: #6e6763; display: block; margin-bottom: 4px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    h2 { margin: 16px 0 8px; font-size: 14px; border-bottom: 1px solid #e6dfd8; padding-bottom: 4px; }
    h3 { margin: 0 0 6px; font-size: 12px; }
    .guide-section-head { display: flex; align-items: center; gap: 6px; }
    .guide-section-head svg, .guide-flow-arrow { display: none; }
    .guide-two-col, .guide-rules-grid, .guide-badges-grid, .guide-stages { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 8px; }
    .guide-card, .guide-rule, .guide-badge-card, .guide-flow-step, .guide-note { border: 1px solid #e6dfd8; border-radius: 8px; padding: 10px; page-break-inside: avoid; }
    .guide-flow { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 8px; }
    .guide-flow-step strong { display: block; margin-bottom: 3px; }
    .chip { display: inline-block; padding: 2px 7px; border-radius: 999px; border: 1px solid #d5cec8; font-size: 10px; font-weight: 600; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #e6dfd8; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #f8f5f2; font-size: 10px; }
    ul, ol { padding-left: 18px; margin: 6px 0; }
    li { margin-bottom: 4px; }
    p { margin: 4px 0; }
  </style>
</head>
<body>${content}</body>
</html>`;
    printHtmlAsPdf(html);
  };

  return (
    <article
      ref={articleRef}
      className="concept-guide"
      data-comment-anchor="concept-guide"
      data-comment-label="Описание концепта раздела Задачи"
    >
      <div className="guide-top-bar">
        <button type="button" className="guide-back-btn" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          Вернуться к задачам
        </button>
        <button
          type="button"
          className="guide-pdf-btn"
          onClick={handleExportPdf}
        >
          <Download size={15} aria-hidden="true" />
          Скачать PDF
        </button>
      </div>

      <header className="guide-hero">
        <span className="guide-eyebrow">VIVI MED · О РАЗДЕЛЕ «ЗАДАЧИ»</span>
        <h1>Как устроен раздел «Задачи»</h1>
        <p className="guide-lead">
          Этот раздел помогает ничего не упустить на всём пути пациента — от
          первой заявки и подготовки к операции до выписки, осмотров и съёмки
          контента. Он задуман так, чтобы одинаково удобно работать и в{" "}
          <strong>частной практике</strong> (когда хирург ведёт пациентов сам
          или с одним помощником), и в <strong>клинике с командой</strong> из
          нескольких менеджеров, ассистентов и SMM-специалиста.
        </p>
      </header>

      <section className="guide-section">
        <div className="guide-section-head">
          <CheckCircle2 size={18} aria-hidden="true" />
          <h2>1. Чем «Задачи» отличаются от «Уведомлений»</h2>
        </div>
        <div className="guide-two-col">
          <div className="guide-card">
            <h3>Раздел «Задачи» — нужно сделать действие</h3>
            <p>
              Сюда попадает только то, что требует конкретного шага: позвонить,
              заказать, проверить, утвердить, выписать. У каждой задачи есть
              ответственный, срок и итог. Она не пропадёт сама, пока её не
              закроют вручную (с кратким результатом) или пока в системе не
              случится нужное событие.
            </p>
            <ul className="guide-list">
              <li>Позвонить новому лиду (3 попытки дозвона)</li>
              <li>Выбрать и заказать импланты, бельё и расходники</li>
              <li>Назначить ассистента и дождаться его подтверждения</li>
              <li>Проверить анализы с отклонениями и утвердить протоколы</li>
              <li>Выбрать, кто выписывает пациента</li>
              <li>Запланировать съёмку операции и загрузить материалы</li>
            </ul>
          </div>
          <div className="guide-card muted-surface">
            <h3>Колокольчик «Уведомления» — просто знать</h3>
            <p>
              Здесь остаются информационные сигналы о том, что уже произошло. Их
              достаточно прочитать — они не требуют отдельного закрытия и не
              захламляют рабочий список задач.
            </p>
            <ul className="guide-list">
              <li>Ассистент загрузил 6 фото после осмотра</li>
              <li>Пациент внёс депозит</li>
              <li>Напоминание: завтра операция в 10:00</li>
              <li>Выполнен вход в аккаунт с нового устройства</li>
              <li>Обновлён базовый шаблон согласий платформы</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-section-head">
          <GitBranch size={18} aria-hidden="true" />
          <h2>2. Статусы и жизненный цикл задачи</h2>
        </div>
        <div className="guide-flow">
          <div className="guide-flow-step">
            <span className="guide-dot status-todo" />
            <strong>К выполнению</strong>
            <span>Задача появилась (сама или вручную) и ждёт начала</span>
          </div>
          <ArrowRight size={16} className="guide-flow-arrow" aria-hidden="true" />
          <div className="guide-flow-step">
            <span className="guide-dot status-in_progress" />
            <strong>В работе</strong>
            <span>Исполнитель взял задачу на себя и занимается ею</span>
          </div>
          <ArrowRight size={16} className="guide-flow-arrow" aria-hidden="true" />
          <div className="guide-flow-step">
            <span className="guide-dot status-waiting" />
            <strong>Ждёт ответа</strong>
            <span>Пауза: ждём пациента, врача, проверку или поставщика</span>
          </div>
          <ArrowRight size={16} className="guide-flow-arrow" aria-hidden="true" />
          <div className="guide-flow-step">
            <span className="guide-dot status-done" />
            <strong>Выполнена / Отменена</strong>
            <span>Закрыта с обязательным итогом или причиной в истории</span>
          </div>
        </div>

        <div className="guide-rules-grid">
          <div className="guide-rule">
            <strong>Просрочено — не статус, а сигнал</strong>
            <p>
              Если срок прошёл, а задача ещё не закрыта, она автоматически
              поднимается в группу «Просрочено» относительно опорной даты
              (23 декабря 2026 · 11:00).
            </p>
          </div>
          <div className="guide-rule">
            <strong>Итог выполнения и причина — всегда в истории</strong>
            <p>
              Нельзя молча закрыть, перенести или отменить задачу: система
              просит пару слов о результате или причине, чтобы любой участник
              видел полную картину в истории.
            </p>
          </div>
          <div className="guide-rule">
            <strong>Клиническая безопасность выше всего</strong>
            <p>
              Задачи по осложнению, допуску по анализам и утверждению протокола
              может отменить только хирург.
            </p>
          </div>
          <div className="guide-rule">
            <strong>Без штрафов и скрытых KPI</strong>
            <p>
              Счётчик переносов и флаги наблюдения нужны, чтобы вовремя заметить
              зависший кейс и защитить пациента, а не для автоматической оценки
              сотрудников.
            </p>
          </div>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-section-head">
          <Tag size={18} aria-hidden="true" />
          <h2>3. Что означают метки и плашки на карточках</h2>
        </div>
        <div className="guide-badges-grid">
          <div className="guide-badge-card">
            <span className="chip chip-muted">Авто</span>
            <p>
              Создана системой автоматически по событию (новая заявка, срок до
              операции, отсутствие анализов, выписка). Многие автозадачи
              закрываются сами, как только выполнено целевое действие.
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-muted">Ручная</span>
            <p>
              Поставлена человеком через «+ Создать задачу» — себе, коллеге или
              в общую очередь, с привязкой к пациенту или без неё (например,
              сверить остатки на складе).
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-danger">Эскалация</span>
            <p>
              Срочное вмешательство: пропущен важный срок (хирург не выбрал
              выписывающего за сутки, нет анализов за 24 ч, просрочен протокол
              &gt;48 ч) или ассистент отклонил участие в операции.
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-flag-complication">Осложнение</span>
            <p>
              Ручной медицинский флаг от врача или ассистента. Поднимает задачу
              в самый верх списка и включает ежедневный контроль у менеджера и
              ассистента до тех пор, пока врач не снимет флаг вручную.
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-flag-high_control">
              Повышенный контроль
            </span>
            <p>
              Ручной флаг усиленного наблюдения: осложнения нет, но пациенту
              нужен более частый контакт и внимание команды в период
              реабилитации.
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-warning">Перенесена ×2</span>
            <p>
              Появляется, если дедлайн переносили 2 раза и более. Помогает
              хирургу и менеджеру заметить зависшую задачу и увидеть все
              причины переносов в истории.
            </p>
          </div>
          <div className="guide-badge-card">
            <span className="chip chip-queue">Общая очередь</span>
            <p>
              Задача пока ни за кем не закреплена. Чтобы начать менять статус,
              нужно нажать «Взять в работу» или назначить ответственного — так
              исключаются двойные звонки пациенту.
            </p>
          </div>
          <div className="guide-badge-card">
            <div className="guide-badge-pair">
              <span className="chip chip-flag-vip">VIP</span>
              <span className="chip chip-flag-problematic">Проблемный</span>
            </div>
            <p>
              Служебные теги пациента, которые повышают приоритет задач и
              предупреждают команду о повышенных требованиях к коммуникации.
            </p>
          </div>
          <div className="guide-badge-card">
            <div className="guide-badge-pair">
              <span className="chip chip-accent">Без лица</span>
              <span className="chip chip-accent">С лицом</span>
              <span className="chip chip-accent">Скрыть тату</span>
            </div>
            <p>
              Условия публикации для SMM. Видны только по операциям, где пациент
              дал согласие на публикацию.
            </p>
          </div>
          <div className="guide-badge-card">
            <div className="guide-badge-pair">
              <span className="chip chip-soft">Ур. 2 · На проверку</span>
              <span className="chip chip-soft">Ур. 3 · Карт-бланш</span>
            </div>
            <p>
              Уровни доверия ассистенту для протоколов: при <strong>Ур. 2</strong>{" "}
              протокол сначала уходит на проверку хирургу; при{" "}
              <strong>Ур. 3 (Карт-бланш)</strong> ассистент может утвердить
              типовой протокол сам (кроме просрочки &gt;48 ч и осложнений).
            </p>
          </div>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-section-head">
          <Users size={18} aria-hidden="true" />
          <h2>4. Частная практика и клиника: зачем «Общая очередь» и 2 менеджера</h2>
        </div>
        <div className="guide-two-col">
          <div className="guide-card">
            <h3>Если это частная практика</h3>
            <p>
              У хирурга может вообще не быть менеджера или быть только один
              помощник. Все входящие заявки и организационные задачи попадают в{" "}
              <strong>Общую очередь</strong> и никогда не теряются: хирург
              видит их в своём разделе «Задачи», может сам взять задачу в работу
              или закрыть её, а также ставить ручные напоминания себе.
            </p>
          </div>
          <div className="guide-card">
            <h3>Если в команде 2+ менеджера</h3>
            <p>
              В демо показаны два менеджера — <strong>Мария</strong> и{" "}
              <strong>Анна</strong>. Когда приходит заявка с сайта или не
              доставилось сообщение пациенту, задача падает в общую очередь: кто
              свободен, тот нажимает «Взять в работу». Если менеджер занят или
              передумал, задачу можно переназначить коллеге или вернуть в общую
              очередь в один клик.
            </p>
          </div>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-section-head">
          <ShieldCheck size={18} aria-hidden="true" />
          <h2>5. Роли и строгие границы видимости</h2>
        </div>
        <div className="guide-table-wrap">
          <table className="guide-table">
            <thead>
              <tr>
                <th>Роль</th>
                <th>Что видит</th>
                <th>Что строго скрыто</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Менеджер</strong>
                </td>
                <td>
                  Свои задачи, «Общая очередь», обзор коллег-менеджеров; ФИО,
                  телефон, орг. статусы, клиентские суммы (стоимость, депозит,
                  остаток).
                </td>
                <td>
                  Чистая прибыль и себестоимость, приватные заметки хирурга,
                  фото для консультации.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Ассистент</strong>
                </td>
                <td>
                  Только свои задачи по назначенным пациентам (операция или
                  первые 2 недели после операции), медицинская сводка,
                  протоколы, выписка, контроль осложнений.
                </td>
                <td>
                  Любые финансовые суммы, чужие пациенты, база лидов, приватные
                  заметки хирурга.
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Хирург</strong>
                </td>
                <td>
                  Две зоны: «Требуют решения» (личные клинические и
                  управленческие задачи) и «Задачи команды» (обзор всех ролей и
                  общей очереди), полная карточка и приватные заметки.
                </td>
                <td>Полный доступ.</td>
              </tr>
              <tr>
                <td>
                  <strong>SMM</strong>
                </td>
                <td>
                  Только операции с разрешённой публикацией и переданные
                  хирургом материалы: инициалы, вид операции, срок в днях,
                  условия публикации, комментарий хирурга.
                </td>
                <td>
                  ФИО, Patient ID, телефон, диагноз, медицинские флаги,
                  финансы; в переданных материалах скрыты клиника и город;
                  поиск по ФИО/ID/телефону отключён.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="guide-note">
          <EyeOff size={15} aria-hidden="true" />
          <span>
            <strong>Правило Patient ID:</strong> видимый номер пациента
            появляется только после проведённой и сохранённой хирургом
            консультации. У лидов и запланированных консультаций номера нет —
            только ФИО и телефон.
          </span>
        </div>
      </section>

      <section className="guide-section">
        <div className="guide-section-head">
          <Layers size={18} aria-hidden="true" />
          <h2>6. Что можно потестировать прямо сейчас</h2>
        </div>
        <div className="guide-stages">
          <div>
            <strong>1. Лиды и консультации</strong>
            <span>Первый звонок, 3 попытки, подготовка, no-show, follow-up</span>
          </div>
          <div>
            <strong>2. Подготовка к операции</strong>
            <span>Импланты, бельё, расходники, депозит, ассистент, SP, согласия</span>
          </div>
          <div>
            <strong>3. Анализы</strong>
            <span>Орг. запрос (Менеджер) строго отделён от мед. допуска (Хирург)</span>
          </div>
          <div>
            <strong>4. Операция и выписка</strong>
            <span>Выбор выписывающего, чек-лист 5 документов, протокол за 48 ч</span>
          </div>
          <div>
            <strong>5. Осмотры и aftercare</strong>
            <span>Автосерия перевязок, фото-контроль, контроль осложнений</span>
          </div>
          <div>
            <strong>6. Контент и медиа</strong>
            <span>Съёмка SMM, передача материалов и запросы на удаление</span>
          </div>
        </div>

        <div className="guide-scenarios">
          <h3>Сценарии для проверки в интерфейсе</h3>
          <ol className="guide-ol">
            <li>
              <strong>Частная практика (хирург работает сам, без менеджера):</strong>{" "}
              переключитесь на <em>Хирурга</em> → откройте вкладку{" "}
              <em>«Общая очередь»</em> → возьмите задачу на себя или закройте
              её с результатом. Также нажмите <em>«+ Создать задачу»</em> и
              поставьте ручное напоминание себе с пациентом или без него.
            </li>
            <li>
              <strong>Каскад выписки (3 роли):</strong> у <em>Хирурга</em> на
              задаче «Выбрать ответственного за выписку» нажмите{" "}
              <em>«Ассистент (Анна Кузнецова)»</em> → переключитесь на{" "}
              <em>Менеджера (Мария)</em> (эскалация по выписке закрылась сама),
              затем на <em>Ассистента</em> (появилась задача «Провести выписку»
              с чек-листом 5 документов).
            </li>
            <li>
              <strong>Защита общей очереди и возврат обратно:</strong> у{" "}
              <em>Менеджера</em> в <em>«Общей очереди»</em> откройте любую
              задачу — увидите, что статус заблокирован до взятия в работу.
              Нажмите <em>«Взять в работу»</em> (задача перейдёт в «В работе»),
              а затем попробуйте нажать <em>«Вернуть в общую очередь»</em> или
              переназначить её второму менеджеру (Анне).
            </li>
            <li>
              <strong>Попытки связи с новым лидом (1/3 → 3/3):</strong> откройте
              «Связаться с новым лидом» (обратите внимание: у лида нет Patient
              ID) → нажмите <em>«Не ответил»</em> три раза и посмотрите, как
              сдвигается дедлайн и задача сама закрывается с итогом «Нет связи».
            </li>
            <li>
              <strong>Отклонения в анализах → досдача:</strong> у{" "}
              <em>Хирурга</em> откройте «Оценить отклонения в анализах» →
              выберите <em>«Требуется досдать»</em>, напишите, что пересдать →
              переключитесь на <em>Менеджера</em> и найдите новую задачу с
              текстом хирурга.
            </li>
            <li>
              <strong>Согласование протокола (Ур. 2 и «Карт-бланш»):</strong> у{" "}
              <em>Ассистента</em> откройте протокол операции — проверьте режим
              «Ур. 2 · На проверку» (создаёт задачу <em>Хирургу</em>, который
              может утвердить или вернуть с комментарием) и режим «Ур. 3 ·
              Карт-бланш» (утверждается сразу).
            </li>
            <li>
              <strong>Назначение ассистента и отклонение участия:</strong> у{" "}
              <em>Менеджера</em> на «Назначить ассистента» выберите{" "}
              <em>Анну Кузнецову</em> или <em>Ольгу Белову</em> → у{" "}
              <em>Ассистента</em> нажмите <em>«Отклонить»</em> с причиной →
              задача вернётся менеджеру с меткой «Эскалация».
            </li>
            <li>
              <strong>Обязательный результат и перенос срока:</strong> откройте
              любую задачу, попробуйте перевести статус в «Выполнена» или
              перенести срок — кнопки неактивны, пока не введён краткий итог
              или причина. После сохранения всё появляется в журнале истории
              внизу шторки.
            </li>
            <li>
              <strong>Приватность SMM и Ассистента:</strong> у <em>Ассистента</em>{" "}
              проверьте отсутствие любых сумм и чужих пациентов; у <em>SMM</em>{" "}
              попробуйте найти «Смирнова» или «PT-001245» — поиск вернёт пусто,
              а по слову «Подтяжка» или «исходник» найдёт нужные задачи (и в
              переданных материалах скрыта даже клиника).
            </li>
            <li>
              <strong>Виды отображения, сортировка и защита Канбана:</strong>{" "}
              переключитесь в <em>Таблицу</em> (кликайте по заголовкам столбцов
              для сортировки) и <em>Канбан</em>, попробуйте перетащить карточку
              в «Выполнена» или «Ждёт ответа» — система откроет шторку и
              попросит указать результат или причину. Проверьте горизонтальную
              прокрутку, сворачивание столбцов и кнопку <em>«Столбцы»</em>.
            </li>
            <li>
              <strong>Возврат выполненной задачи хирургом и смена ответственного:</strong>{" "}
              у <em>Хирурга</em> в срезе <em>«Выполнено»</em> откройте любую
              задачу и переведите статус обратно в «В работе» — система запросит
              обязательное описание доработки, позволит сменить исполнителя и
              отправит уведомление в колокольчик выбранному сотруднику.
            </li>
            <li>
              <strong>Каталог имплантов и Surgeon’s Preference Card:</strong> у{" "}
              <em>Хирурга</em> на «Выбрать импланты» воспользуйтесь поиском по
              каталогу (Mentor, Motiva, Polytech) и запасной парой — после
              утверждения менеджеру создастся задача на заказ. На{" "}
              <em>Preference Card</em> проверьте оба исхода: утверждение и
              кнопку <em>«Нужна доработка»</em> (уходит менеджеру).
            </li>
            <li>
              <strong>Редактирование мед. сводки и приватной заметки:</strong> у{" "}
              <em>Хирурга</em> откройте задачу пациента и нажмите{" "}
              <em>«Изменить»</em> у медицинской сводки или приватной заметки —
              правки логируются в хронологии (причём запись о приватной заметке
              видна только хирургу).
            </li>
            <li>
              <strong>«Операция под вопросом» и колокольчик уведомлений:</strong>{" "}
              у <em>Хирурга</em> на задаче отклонений в анализах нажмите{" "}
              <em>«Операция под вопросом»</em> — опишите медицинский риск,
              переключитесь на <em>Менеджера (Мария)</em> и откройте кнопку{" "}
              <em>«Уведомления»</em> в шапке (там же вкладка сроков автозадач
              SLA).
            </li>
            <li>
              <strong>Архив задач и экспорт в CSV / PDF:</strong> в срезе{" "}
              <em>«Выполнено»</em> перенесите задачу в архив по одной или кнопкой{" "}
              <em>«В архив все»</em>, затем откройте срез <em>«Архив»</em>{" "}
              (сотрудник видит свои, хирург — всей команды). В шапке нажмите{" "}
              <em>«Экспорт»</em> и выгрузите список в CSV или PDF (с соблюдением
              маскирования роли).
            </li>
          </ol>
        </div>
      </section>

      <div className="guide-bottom-bar">
        <button type="button" className="primary" onClick={onBack}>
          Перейти к задачам
        </button>
      </div>
    </article>
  );
}

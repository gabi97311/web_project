import { useEffect, useState } from 'react';
import { academy } from '../../api';
import Icon from '../../components/Icon';
import { useToast } from '../../components/ToastContext';

const SAMPLE_CSV = [
  'title,content,target_gesture,is_interactive,video_url,order_index',
  'Буква А,Сожмите пальцы в кулак и прижмите большой палец сбоку.,А,true,,1',
  'Буква Б,Вытяните указательный и средний пальцы вверх.,Б,true,,2',
  'Приветствие «Сәлем»,Плавное движение раскрытой ладонью вперёд.,Сәлем,false,https://example.com/demo.mp4,3',
].join('\n');

export default function LessonCsvImport({ modules, onImported }) {
  const toast = useToast();
  const [moduleId, setModuleId] = useState(modules[0]?.id || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  useEffect(() => {
    if (!moduleId && modules.length > 0) {
      setModuleId(modules[0].id);
    }
  }, [modules, moduleId]);

  const downloadTemplate = () => {
    const blob = new Blob(['\uFEFF' + SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'qolqanat-lessons-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setReport(null);

    if (!moduleId) {
      setError('Сначала создайте хотя бы один модуль в программе курса.');
      return;
    }
    if (!file) {
      setError('Выберите CSV-файл для импорта.');
      return;
    }

    setBusy(true);
    try {
      const res = await academy.lessons.importCsv(moduleId, file);
      setReport(res);
      if (res.imported_count > 0) {
        toast.success(`Импортировано уроков: ${res.imported_count}${res.failed_count ? `, с ошибками: ${res.failed_count}` : ''}.`);
        onImported?.();
      } else {
        toast.error('Ни одна строка не прошла валидацию. Проверьте отчёт ошибок.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel csv-import">
      <div className="csv-import__head">
        <div>
          <h2>Массовый импорт уроков из CSV</h2>
          <p>
            Загрузите UTF-8 CSV-файл с колонками <code>title</code> (обязательно),{' '}
            <code>content</code>, <code>target_gesture</code>, <code>is_interactive</code>,{' '}
            <code>video_url</code>, <code>order_index</code>. Валидные строки сохранятся в БД,
            а для ошибочных отобразятся номера строк и причины.
          </p>
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={downloadTemplate}>
          <Icon name="download" size={16} /> Скачать шаблон CSV
        </button>
      </div>

      {error && <p className="alert" role="alert">{error}</p>}

      {modules.length === 0 ? (
        <p className="alert" role="status">
          В этом курсе пока нет модулей. Перейдите во вкладку «Программа курса» и добавьте модуль.
        </p>
      ) : (
        <form className="csv-import__form" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="csv-target-module">Целевой модуль</label>
            <select
              id="csv-target-module"
              className="select-input"
              value={moduleId}
              disabled={busy}
              onChange={(e) => setModuleId(e.target.value)}
            >
              {modules.map((m, idx) => (
                <option key={m.id} value={m.id}>
                  {idx + 1}. {m.title} ({m.lessons.length} ур.)
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="csv-file-input">CSV-файл (.csv, до 2 МБ)</label>
            <input
              id="csv-file-input"
              type="file"
              accept=".csv,text/csv"
              className="csv-import__file"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError('');
              }}
            />
          </div>

          <div>
            <button type="submit" className="btn btn--solid" disabled={busy}>
              <Icon name="upload" size={17} />
              <span>{busy ? 'Проверяем и импортируем…' : 'Импортировать уроки'}</span>
            </button>
          </div>
        </form>
      )}

      {report && (
        <div className="csv-report" role="status">
          <div className="csv-report__summary">
            <div className="admin-stat">
              <span>Всего строк</span>
              <strong>{report.total_rows}</strong>
            </div>
            <div className="admin-stat">
              <span>Сохранено в БД</span>
              <strong className="csv-ok">{report.imported_count}</strong>
            </div>
            <div className="admin-stat">
              <span>Отклонено с ошибками</span>
              <strong className="csv-err">{report.failed_count}</strong>
            </div>
          </div>

          {report.imported_lessons.length > 0 && (
            <div className="csv-report__block">
              <h3>Добавленные уроки</h3>
              <ul className="csv-list">
                {report.imported_lessons.map((l) => (
                  <li key={l.id}>
                    <strong>{l.title}</strong>
                    {l.target_gesture && <span className="badge">Жест: {l.target_gesture}</span>}
                    {l.is_interactive && <span className="badge badge--accent">Перчатка</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.row_errors.length > 0 && (
            <div className="csv-report__block">
              <h3>Ошибки валидации по строкам</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th scope="col">Строка CSV</th>
                      <th scope="col">Название</th>
                      <th scope="col">Причины ошибки</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.row_errors.map((re) => (
                      <tr key={re.row_number}>
                        <td data-label="Строка CSV"><strong>#{re.row_number}</strong></td>
                        <td data-label="Название">{re.title || '—'}</td>
                        <td data-label="Причины">{re.errors.join(' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

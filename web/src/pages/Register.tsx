import { useEffect, useRef, useState, type FormEvent } from 'react';
import { categories } from '../../../shared/discovery';
import { MAX_IMAGE_BYTES, OFFSETS, validateRegistration, type RegistrationFieldErrors } from '../../../shared/moderation';
import { categoryLabels } from '../categories';
import { getCities } from '../discovery-api';
import { submitListing } from '../register/register-api';
import '../moderation.css';

type Name = keyof RegistrationFieldErrors | 'image';
type Errors = Partial<Record<Name, string>>;

const text = {
  required: 'יש למלא שדה זה',
  invalid: 'הערך אינו תקין',
  imageType: 'אפשר להעלות רק תמונות JPEG או PNG',
  imageSize: 'התמונה גדולה מדי. הגודל המרבי הוא 2MB',
  failed: 'לא הצלחנו לשלוח את הרישום. נסו שוב',
  success: 'העסק נשלח לבדיקה. נעדכן אותך בוואטסאפ כשהבדיקה תסתיים.',
};

function imageProblem(file: File | undefined) {
  if (!file) return undefined;
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') return text.imageType;
  return file.size > MAX_IMAGE_BYTES ? text.imageSize : undefined;
}

export default function Register() {
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [failed, setFailed] = useState(false);
  const [done, setDone] = useState(false);
  const [sending, setSending] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    getCities(controller.signal).then(setCities, () => {});
    return () => controller.abort();
  }, []);

  function show(next: Errors) {
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    setDone(false);
    setFailed(false);
    const data = new FormData(event.currentTarget);
    const file = data.get('image') instanceof File && (data.get('image') as File).size > 0 ? data.get('image') as File : undefined;
    if (!file) data.delete('image');
    const checked = validateRegistration(Object.fromEntries([...data].filter(([key]) => key !== 'image')));
    const next: Errors = checked.ok ? {} : { ...checked.fields };
    const problem = imageProblem(file);
    if (problem) next.image = problem;
    if (Object.keys(next).length > 0) return show(next);

    setErrors({});
    setSending(true);
    const outcome = await submitListing(data);
    setSending(false);
    if (outcome.kind === 'created') {
      form.current?.reset();
      setDone(true);
    } else if (outcome.kind === 'fields') {
      show(outcome.fields);
    } else if (outcome.kind === 'image') {
      show({ image: outcome.problem === 'size' ? text.imageSize : text.imageType });
    } else {
      setFailed(true);
    }
  }

  function field(name: Name, label: string, control: (props: object) => React.ReactNode, wide = true) {
    const error = errors[name];
    const message = error === 'required' ? text.required : error === 'invalid' ? text.invalid : error;
    const props = { id: `lm-${name}`, name, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `lm-${name}-error` : undefined };
    return (
      <div className={wide ? 'lm-field' : 'lm-field lm-half'}>
        <label className="lm-label" htmlFor={`lm-${name}`}>{label}</label>
        {control(props)}
        {error && <p className="lm-error" id={`lm-${name}-error`} role="alert">{message}</p>}
      </div>
    );
  }

  return (
    <main className="lm-page" dir="rtl">
      <h1 className="lm-title" id="lm-register-title">רישום עסק</h1>
      <form className="lm-form" dir="rtl" ref={form} noValidate aria-labelledby="lm-register-title" onSubmit={submit}>
        {field('name', 'שם העסק', props => <input className="lm-control" autoComplete="organization" {...props} />)}
        {field('category', 'קטגוריה', props => (
          <select className="lm-control" {...props}>
            {categories.map(id => <option key={id} value={id}>{categoryLabels[id]}</option>)}
          </select>
        ))}
        {field('city', 'עיר', props => (
          <select className="lm-control" defaultValue="" {...props}>
            <option value="">בחירת עיר</option>
            {cities.map(city => <option key={city.id} value={city.id}>{city.name}</option>)}
          </select>
        ))}
        {field('neighborhood', 'שכונה', props => <input className="lm-control" {...props} />)}
        {field('phone', 'טלפון העסק', props => <input className="lm-control lm-ltr" type="tel" autoComplete="tel" {...props} />)}
        {field('submitterPhone', 'טלפון לעדכונים בוואטסאפ', props => <input className="lm-control lm-ltr" type="tel" autoComplete="tel" {...props} />)}
        <div className="lm-row">
          {field('opens', 'שעת פתיחה', props => <input className="lm-control lm-ltr" type="time" {...props} />, false)}
          {field('closes', 'שעת סגירה', props => <input className="lm-control lm-ltr" type="time" {...props} />, false)}
        </div>
        {field('fridayOffsetMinutes', 'סגירה בערב שבת', props => (
          <select className="lm-control" defaultValue="60" {...props}>
            {OFFSETS.map(minutes => <option key={minutes} value={minutes}>{minutes} דקות לפני השקיעה</option>)}
          </select>
        ))}
        {field('image', 'תמונה (אופציונלי)', props => <input className="lm-control" type="file" accept="image/jpeg,image/png" {...props} />)}
        <button className="lm-submit" type="submit" disabled={sending}>שליחה לבדיקה</button>
        {failed && <p className="lm-error" role="alert">{text.failed}</p>}
      </form>
      <div className="lm-status" role="status">{done && text.success}</div>
    </main>
  );
}

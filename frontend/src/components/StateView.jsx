import Splash from './Splash';

// Единый показ состояний загрузки / ошибки для страниц с useFetch.
export default function StateView({ loading, error, onRetry, children }) {
  if (loading) return <Splash />;
  if (error) {
    return (
      <div className="container state">
        <p className="alert" role="alert">{error.message}</p>
        {onRetry && <button className="btn btn--ghost btn--sm" onClick={onRetry}>Повторить</button>}
      </div>
    );
  }
  return children;
}

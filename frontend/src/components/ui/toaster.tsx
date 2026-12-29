import * as React from 'react';

export interface ToastProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
}

const TOAST_LIMIT = 5;
const TOAST_REMOVE_DELAY = 5000;

type Toast = ToastProps & {
  id: string;
  open?: boolean;
  dismiss?: () => void;
  update?: (props: ToastProps) => void;
};

type State = {
  toasts: Toast[];
};

let count = 0;
function genId() {
  count = (count + 1) % Number.MAX_SAFE_INTEGER;
  return count.toString();
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

let dispatchRef: React.Dispatch<
  | { type: 'ADD_TOAST'; toast: Toast }
  | { type: 'UPDATE_TOAST'; toast: Toast }
  | { type: 'DISMISS_TOAST'; toastId?: string }
  | { type: 'REMOVE_TOAST'; toastId?: string }
> | null = null;

export function setToastDispatch(
  dispatch: React.Dispatch<
    | { type: 'ADD_TOAST'; toast: Toast }
    | { type: 'UPDATE_TOAST'; toast: Toast }
    | { type: 'DISMISS_TOAST'; toastId?: string }
    | { type: 'REMOVE_TOAST'; toastId?: string }
  >
) {
  dispatchRef = dispatch;
}

function reducer(
  state: State,
  action:
    | { type: 'ADD_TOAST'; toast: Toast }
    | { type: 'UPDATE_TOAST'; toast: Toast }
    | { type: 'DISMISS_TOAST'; toastId?: string }
    | { type: 'REMOVE_TOAST'; toastId?: string }
): State {
  switch (action.type) {
    case 'ADD_TOAST':
      return {
        ...state,
        toasts: [action.toast, ...state.toasts].slice(0, TOAST_LIMIT),
      };
    case 'UPDATE_TOAST':
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === action.toast.id ? { ...t, ...action.toast } : t
        ),
      };
    case 'DISMISS_TOAST': {
      const { toastId } = action;
      if (toastId) addToRemoveQueue(toastId);
      else {
        state.toasts.forEach((t) => {
          addToRemoveQueue(t.id);
        });
      }
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === toastId || toastId === undefined ? { ...t, open: false } : t
        ),
      };
    }
    case 'REMOVE_TOAST':
      if (action.toastId === undefined) return { ...state, toasts: [] };
      return {
        ...state,
        toasts: state.toasts.filter((t) => t.id !== action.toastId),
      };
    default:
      return state;
  }
}

const addToRemoveQueue = (toastId: string) => {
  if (toastTimeouts.has(toastId)) return;
  const timeout = setTimeout(() => {
    toastTimeouts.delete(toastId);
    if (dispatchRef) {
      dispatchRef({ type: 'REMOVE_TOAST', toastId });
    }
  }, TOAST_REMOVE_DELAY);
  toastTimeouts.set(toastId, timeout);
};

export function toast({ ...props }: ToastProps) {
  const id = genId();
  const update = (props: ToastProps) => {
    if (dispatchRef) {
      dispatchRef({ type: 'UPDATE_TOAST', toast: { ...props, id } });
    }
  };
  const dismiss = () => {
    if (dispatchRef) {
      dispatchRef({ type: 'DISMISS_TOAST', toastId: id });
    }
  };

  if (dispatchRef) {
    dispatchRef({
      type: 'ADD_TOAST',
      toast: { ...props, id, open: true },
    });
  }

  return { id, dismiss, update };
}

const initialState: State = { toasts: [] };

const ToastProvider = React.createContext<{
  state: State;
  dispatch: React.Dispatch<
    | { type: 'ADD_TOAST'; toast: Toast }
    | { type: 'UPDATE_TOAST'; toast: Toast }
    | { type: 'DISMISS_TOAST'; toastId?: string }
    | { type: 'REMOVE_TOAST'; toastId?: string }
  >;
} | null>(null);

export function ToastProviderComponent({
  children,
}: { children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(reducer, initialState);

  React.useEffect(() => {
    setToastDispatch(dispatch);
  }, [dispatch]);

  return (
    <ToastProvider.Provider value={{ state, dispatch }}>
      {children}
      <div
        className="fixed top-0 right-0 z-50 p-4 flex flex-col gap-2 pointer-events-none"
      >
        {state.toasts.map((toast) => {
          const key = `toast-${toast.id}`;
          return (
            <div
              key={key}
              className="pointer-events-auto flex w-full max-w-xs flex-col gap-1 p-4 rounded-lg border bg-paper shadow-lg"
            >
              <div className="flex gap-3">
                {toast.title && (
                  <h3 className="text-sm font-semibold text-ink">{toast.title}</h3>
                )}
                {toast.description && (
                  <p className="text-sm text-ink-soft">{toast.description}</p>
                )}
              </div>
              {toast.action && (
                <button
                  onClick={() => toast.dismiss}
                  className="text-sm text-cobalt hover:underline"
                >
                  {toast.action}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </ToastProvider.Provider>
  );
}

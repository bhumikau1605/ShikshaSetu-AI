import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { spring } from '@/lib/motion';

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
    addToRemoveQueue(id);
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
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-center gap-2 sm:bottom-6"
      >
        <AnimatePresence initial={false}>
          {state.toasts.map((toast) => (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={spring}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-ink py-3 pl-4 pr-2 text-paper shadow-panel"
            >
              <div className="min-w-0 flex-1 text-sm">
                {toast.title && <p className="font-semibold">{toast.title}</p>}
                {toast.description && <p className="text-paper/75 break-words">{toast.description}</p>}
                {toast.action && <div className="mt-2">{toast.action}</div>}
              </div>
              <button
                type="button"
                aria-label="Dismiss message"
                onClick={() => dispatch({ type: 'REMOVE_TOAST', toastId: toast.id })}
                className="rounded-md p-1.5 text-paper/60 transition hover:bg-white/10 hover:text-paper"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastProvider.Provider>
  );
}

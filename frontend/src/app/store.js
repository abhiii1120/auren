import { configureStore } from "@reduxjs/toolkit";
import authReducer from "../features/auth/state/authSlice";
import chatReducer from "../features/chat/state/chatSlice";
import { bootstrapSession } from "../features/auth/state/authThunk";

export const store = configureStore({
  reducer: {
    auth: authReducer,
    chat: chatReducer,
  },
});

// Eagerly restore session as soon as the app bundle loads
store.dispatch(bootstrapSession());

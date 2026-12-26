/** Where in Records a session was opened from. */
export type RecordsOrigin =
  | Readonly<{ representation: 'list' }>
  | Readonly<{ representation: 'calendar'; selectedDateKey: string }>

/** The same place, and the session to put the focus back on. */
export type RecordsReturn = RecordsOrigin &
  Readonly<{ restoreFocusSessionId: string }>

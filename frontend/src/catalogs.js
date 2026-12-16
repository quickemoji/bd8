const statusChoices = {
  radioStations: ['активна', 'неактивна', 'списана'],
  programs: ['активна', 'неактивна'],
  hosts: ['активный', 'в отпуске', 'на больничном', 'неактивный'],
  tracks: ['доступен', 'недоступен', 'нет лицензии'],
  listeners: ['активный', 'заблокирован'],
}

export const catalogPageSize = 10

export const catalogs = {
  'radio-stations': {
    endpoint: 'radio-stations',
    primaryKey: 'radio_station_id',
    title: 'Радиостанции',
    singular: 'радиостанцию',
    activeStatus: 'активна',
    columns: [
      { key: 'frequency_mhz', label: 'Частота', type: 'frequency' },
      { key: 'address', label: 'Адрес' },
      { key: 'status', label: 'Статус', type: 'status' },
    ],
    fields: [
      {
        key: 'frequency_mhz',
        label: 'Частота, МГц',
        type: 'number',
        required: true,
        min: '0.1',
        max: '999.9',
        step: '0.1',
      },
      { key: 'address', label: 'Адрес', type: 'text', required: true, maxLength: 255 },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: statusChoices.radioStations,
      },
    ],
  },
  programs: {
    endpoint: 'programs',
    primaryKey: 'program_id',
    title: 'Программы',
    singular: 'программу',
    activeStatus: 'активна',
    columns: [
      { key: 'name', label: 'Название' },
      { key: 'description', label: 'Описание', type: 'empty' },
      { key: 'status', label: 'Статус', type: 'status' },
      { key: 'accepts_song_requests', label: 'Принимает заявки', type: 'boolean' },
    ],
    fields: [
      { key: 'name', label: 'Название', type: 'text', required: true, maxLength: 150 },
      { key: 'description', label: 'Описание', type: 'textarea' },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: statusChoices.programs,
      },
      { key: 'accepts_song_requests', label: 'Принимает заявки', type: 'checkbox' },
    ],
  },
  hosts: {
    endpoint: 'hosts',
    primaryKey: 'host_id',
    title: 'Ведущие',
    singular: 'ведущего',
    activeStatus: 'активный',
    columns: [
      { key: 'full_name', label: 'ФИО' },
      { key: 'status', label: 'Статус', type: 'status' },
    ],
    fields: [
      { key: 'full_name', label: 'ФИО', type: 'text', required: true, maxLength: 200 },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: statusChoices.hosts,
      },
    ],
  },
  tracks: {
    endpoint: 'tracks',
    primaryKey: 'track_id',
    title: 'Треки',
    singular: 'трек',
    activeStatus: 'доступен',
    columns: [
      { key: 'name', label: 'Название' },
      { key: 'release_date', label: 'Дата выпуска', type: 'date' },
      { key: 'duration', label: 'Длительность' },
      { key: 'status', label: 'Статус', type: 'status' },
    ],
    fields: [
      { key: 'name', label: 'Название', type: 'text', required: true, maxLength: 200 },
      { key: 'release_date', label: 'Дата выпуска', type: 'date' },
      {
        key: 'duration',
        label: 'Длительность',
        type: 'text',
        required: true,
        placeholder: 'ЧЧ:ММ:СС',
        pattern: '\\d{1,3}:\\d{2}:\\d{2}(\\.\\d{1,6})?',
        title: 'Введите длительность в формате ЧЧ:ММ:СС',
      },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: statusChoices.tracks,
      },
    ],
  },
  genres: {
    endpoint: 'genres',
    primaryKey: 'genre_id',
    title: 'Жанры',
    singular: 'жанр',
    columns: [{ key: 'name', label: 'Название' }],
    fields: [{ key: 'name', label: 'Название', type: 'text', required: true, maxLength: 100 }],
  },
  artists: {
    endpoint: 'artists',
    primaryKey: 'artist_id',
    title: 'Исполнители',
    singular: 'исполнителя',
    columns: [
      { key: 'pseudonym', label: 'Псевдоним' },
      { key: 'date_of_birth', label: 'Дата рождения', type: 'date' },
    ],
    fields: [
      { key: 'pseudonym', label: 'Псевдоним', type: 'text', required: true, maxLength: 200 },
      { key: 'date_of_birth', label: 'Дата рождения', type: 'date' },
    ],
  },
  listeners: {
    endpoint: 'listeners',
    primaryKey: 'listener_id',
    title: 'Слушатели',
    singular: 'слушателя',
    activeStatus: 'активный',
    columns: [
      { key: 'name', label: 'Имя' },
      { key: 'status', label: 'Статус', type: 'status' },
    ],
    fields: [
      { key: 'name', label: 'Имя', type: 'text', required: true, maxLength: 150 },
      {
        key: 'status',
        label: 'Статус',
        type: 'select',
        required: true,
        options: statusChoices.listeners,
      },
    ],
  },
}

export const catalogNavigation = [
  { key: 'radio-stations', label: 'Радиостанции', icon: 'radio' },
  { key: 'programs', label: 'Программы', icon: 'programs' },
  { key: 'hosts', label: 'Ведущие', icon: 'hosts' },
  { key: 'tracks', label: 'Треки', icon: 'tracks' },
  { key: 'genres', label: 'Жанры', icon: 'genres' },
  { key: 'artists', label: 'Исполнители', icon: 'artists' },
  { key: 'listeners', label: 'Слушатели', icon: 'listeners' },
]

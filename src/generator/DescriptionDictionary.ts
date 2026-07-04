/**
 * Static word/phrase dictionaries the generator consults when inferring
 * human-readable descriptions from identifier names and type names.
 * Isolated in its own module so the phrase lists can grow independently
 * of the generation logic itself (Open/Closed Principle).
 */
export class DescriptionDictionary {
  /** Verb prefixes mapped to a present-tense phrase used to open a method description. */
  static readonly VERB_PHRASES: Record<string, string> = {
    get: 'Returns',
    set: 'Sets',
    is: 'Checks whether',
    has: 'Checks whether',
    can: 'Checks whether',
    should: 'Checks whether',
    calculate: 'Calculates',
    compute: 'Computes',
    find: 'Finds',
    search: 'Searches for',
    load: 'Loads',
    save: 'Saves',
    delete: 'Deletes',
    remove: 'Removes',
    update: 'Updates',
    create: 'Creates a new',
    build: 'Builds',
    generate: 'Generates',
    validate: 'Validates',
    verify: 'Verifies',
    parse: 'Parses',
    convert: 'Converts',
    transform: 'Transforms',
    initialize: 'Initializes',
    init: 'Initializes',
    reset: 'Resets',
    clear: 'Clears',
    add: 'Adds',
    insert: 'Inserts',
    append: 'Appends',
    register: 'Registers',
    unregister: 'Unregisters',
    open: 'Opens',
    close: 'Closes',
    start: 'Starts',
    stop: 'Stops',
    pause: 'Pauses',
    resume: 'Resumes',
    connect: 'Connects to',
    disconnect: 'Disconnects from',
    send: 'Sends',
    receive: 'Receives',
    process: 'Processes',
    handle: 'Handles',
    execute: 'Executes',
    run: 'Runs',
    apply: 'Applies',
    merge: 'Merges',
    copy: 'Copies',
    clone: 'Clones',
    export: 'Exports',
    import: 'Imports',
    fetch: 'Fetches',
    retrieve: 'Retrieves',
    refresh: 'Refreshes',
    sync: 'Synchronizes',
    notify: 'Notifies',
    enable: 'Enables',
    disable: 'Disables',
    toggle: 'Toggles',
    filter: 'Filters',
    sort: 'Sorts',
    format: 'Formats',
    print: 'Prints',
    log: 'Logs',
    write: 'Writes',
    read: 'Reads',
  };

  /** Common parameter name fragments mapped to a short description. */
  static readonly PARAM_PHRASES: Record<string, string> = {
    id: 'unique identifier',
    uuid: 'universally unique identifier',
    key: 'lookup key',
    value: 'value',
    count: 'number of items',
    size: 'size',
    length: 'length',
    index: 'zero-based index',
    idx: 'zero-based index',
    name: 'name',
    title: 'title',
    path: 'file path',
    filepath: 'file path',
    filename: 'name of the file',
    dir: 'directory path',
    directory: 'directory path',
    url: 'URL',
    uri: 'URI',
    list: 'list of items',
    array: 'array of items',
    set: 'set of items',
    map: 'mapping',
    config: 'configuration',
    configuration: 'configuration',
    settings: 'settings',
    options: 'options',
    params: 'parameters',
    args: 'arguments',
    user: 'user object',
    username: 'username',
    password: 'password',
    email: 'email address',
    customer: 'customer object',
    employee: 'employee object',
    order: 'order object',
    product: 'product object',
    request: 'request object',
    response: 'response object',
    data: 'data',
    payload: 'payload',
    input: 'input value',
    output: 'output value',
    result: 'result',
    date: 'date',
    time: 'time',
    timestamp: 'timestamp',
    amount: 'amount',
    price: 'price',
    total: 'total',
    status: 'status',
    state: 'state',
    type: 'type',
    flag: 'flag',
    enabled: 'flag indicating whether the feature is enabled',
    callback: 'callback to invoke',
    listener: 'listener to notify',
    handler: 'handler to invoke',
    context: 'context',
    connection: 'connection',
    session: 'session',
    token: 'token',
    message: 'message',
    reason: 'reason',
    error: 'error',
    exception: 'exception',
    node: 'node',
    parent: 'parent element',
    child: 'child element',
    items: 'items',
    entries: 'entries',
  };

  /** Looks up a description for a parameter by matching common suffixes/substrings of its lowercase camel-split words. */
  static describeParameter(words: string[]): string | null {
    if (words.length === 0) {
      return null;
    }
    const lastWord = words[words.length - 1];
    if (this.PARAM_PHRASES[lastWord]) {
      return this.PARAM_PHRASES[lastWord];
    }
    const joined = words.join('');
    for (const key of Object.keys(this.PARAM_PHRASES)) {
      if (joined === key) {
        return this.PARAM_PHRASES[key];
      }
    }
    // Try matching by suffix, e.g. "userId" -> words ["user","id"] -> last word "id" already checked above.
    // Try matching the whole phrase for two-word combos like "file path".
    const phrase = words.join(' ');
    if (this.PARAM_PHRASES[phrase.replace(/\s/g, '')]) {
      return this.PARAM_PHRASES[phrase.replace(/\s/g, '')];
    }
    return null;
  }
}

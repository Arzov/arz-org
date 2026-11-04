// State Management — Arzov Standard
//
// Two patterns, choose by complexity:
//
// 1) Inline mutableStateOf — simple screens (≤3 fields, no chained validation, no side effects)
// 2) Plain state-holder ViewModel — complex screens (≥4 fields OR chained validation OR side effects OR dialogs/branching)
//
// No androidx.lifecycle.ViewModel, no Koin, no DI framework.
// Wiring is manual via `remember { ... }` in App.kt, scoped to the screen's branch.

// ============================================================
// Pattern 2 — Plain state-holder ViewModel (the standard)
// ============================================================

// app/{entity}/{Feature}UiState.kt   — entity that owns the data (e.g. app/user/ for register/login)
data class RegisterUiState(
    val email: String = "",
    val password: String = "",
    // ... other fields
    val isLoading: Boolean = false,
    val errorCode: String? = null,            // never raw strings — always errorCode
    val codeSentPayload: PendingRegistration? = null, // side-effect signal
)

// app/{entity}/{Feature}ViewModel.kt
class RegisterViewModel(
    private val scope: CoroutineScope,         // injected from rememberCoroutineScope()
    private val sendValidationCodeService: SendValidationCodeService,
) {
    private val _uiState = MutableStateFlow(RegisterUiState())
    val uiState: StateFlow<RegisterUiState> = _uiState.asStateFlow()

    fun onEmailChange(value: String) {
        _uiState.value = _uiState.value.copy(email = value, errorCode = null)
    }

    fun onSubmit() {
        val s = _uiState.value
        val ve = FieldValidator.email(s.email.trim())
            ?: FieldValidator.password(s.password)
        if (ve != null) {
            _uiState.value = s.copy(errorCode = ve.code)
            return
        }
        _uiState.value = s.copy(isLoading = true, errorCode = null)
        scope.launch {
            try {
                val result = sendValidationCodeService.execute(s.email.trim())
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    codeSentPayload = PendingRegistration(/* ... */),
                )
            } catch (e: Exception) {
                val code = (e as? AppException)?.code ?: "ERROR_UNKNOWN"
                _uiState.value = _uiState.value.copy(isLoading = false, errorCode = code)
            }
        }
    }

    fun onCodeSentConsumed() {
        _uiState.value = _uiState.value.copy(codeSentPayload = null)
    }
}

// ui/{view}/screen/{Feature}Screen.kt   — VIEW grouping (e.g. ui/auth/screen/RegisterScreen.kt)
@Composable
fun RegisterScreen(
    viewModel: RegisterViewModel,
    onCodeSent: (PendingRegistration) -> Unit,    // side effects via callback
    onNavigateToLogin: () -> Unit,
) {
    val state by viewModel.uiState.collectAsState()

    // Side-effect bridge: state signal -> callback
    LaunchedEffect(state.codeSentPayload) {
        state.codeSentPayload?.let {
            onCodeSent(it)
            viewModel.onCodeSentConsumed()
        }
    }

    Column {
        TextField(value = state.email, onValueChange = viewModel::onEmailChange)
        // ...
        state.errorCode?.let { Text(ErrorCodeTranslator.translate(it)) }  // never raw strings
        Button(onClick = viewModel::onSubmit, enabled = !state.isLoading) { /* ... */ }
    }
}

// App.kt — wiring (lifecycle scoped to the screen branch, NOT to App() global)
when (screen) {
    Screen.Register -> {
        val coroutineScope = rememberCoroutineScope()
        val registerViewModel = remember {
            RegisterViewModel(
                scope = coroutineScope,
                sendValidationCodeService = sendValidationCodeService,
            )
        }
        RegisterScreen(
            viewModel = registerViewModel,
            onCodeSent = { pending -> screen = Screen.ValidateEmail(pending) },
            onNavigateToLogin = { screen = Screen.Start },
        )
    }
}

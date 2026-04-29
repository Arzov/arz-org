// app/login/LoginViewModel.kt
class LoginViewModel(private val loginUseCase: LoginUseCase) : ViewModel() {
    private val _state = MutableStateFlow<LoginState>(LoginState.Idle)
    val state: StateFlow<LoginState> = _state.asStateFlow()

    fun login(email: String, password: String) {
        _state.value = LoginState.Loading
        viewModelScope.launch {
            _state.value = loginUseCase(email, password)
        }
    }
}

sealed class LoginState {
    object Idle : LoginState()
    object Loading : LoginState()
    data class Success(val token: String) : LoginState()
    data class Error(val message: String) : LoginState()
}

// ui/login/screen/LoginScreen.kt
@Composable
fun LoginScreen(viewModel: LoginViewModel = koinViewModel()) {
    val state by viewModel.state.collectAsState()
    when (state) {
        is LoginState.Loading -> CircularProgressIndicator()
        is LoginState.Error -> Text((state as LoginState.Error).message)
        else -> LoginForm(onLogin = viewModel::login)
    }
}

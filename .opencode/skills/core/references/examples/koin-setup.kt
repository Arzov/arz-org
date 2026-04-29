// infra/_config/koin/AppModule.kt
val appModule = module {
    // Infrastructure
    single { MongoClient(getProperty("MONGO_URI")).getDatabase("streeling") }
    single<UserRepository> { UserMongoRepository(get()) }

    // Use Cases
    single { LoginUseCase(get(), get()) }
    factory { ProfileUseCase(get()) }
}

// Application.kt
fun Application.configureKoin() {
    install(Koin) { modules(appModule) }
}

fun Application.configureRouting() {
    val loginUseCase: LoginUseCase by inject()
    routing { loginRoutes(loginUseCase) }
}

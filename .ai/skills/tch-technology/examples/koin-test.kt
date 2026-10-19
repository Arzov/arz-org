// test/app/user/LoginUseCaseTest.kt — use case lives in app/user/ (entity-based)
class LoginUseCaseTest {
    private val userRepo = mockk<UserRepository>()
    private val hasher = mockk<PasswordHasher>()
    private val useCase = LoginUseCase(userRepo, hasher)

    @Test
    fun `login succeeds with valid credentials`() = runTest {
        val user = User(id = ObjectId(), email = "a@b.com", passwordHash = "hashed")
        coEvery { userRepo.findByEmail("a@b.com") } returns user
        coEvery { hasher.verify("pass", "hashed") } returns true

        val result = useCase.login("a@b.com", "pass")

        assert(result.token.isNotEmpty())
    }

    @Test
    fun `login throws on invalid credentials`() = runTest {
        coEvery { userRepo.findByEmail(any()) } returns null

        assertThrows<InvalidCredentialsException> {
            useCase.login("x@y.com", "wrong")
        }
    }
}
